/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import isEqual from 'lodash/isEqual';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { Loader } from 'semantic-ui-react';
import * as Y from 'yjs';
import { Awareness } from 'y-protocols/awareness';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import CollabProvider from '../../../utils/collab-provider';
import { tableToSnapshot } from '../../../utils/sheet-csv';
import {
  buildDocFromSnapshot,
  createBlankSnapshot,
  createUndoManager,
  docToSnapshot,
} from '../../../utils/sheet-doc';
import { takePendingImport } from '../../../utils/sheet-import';
import { getUserColor } from '../../pages/PageEditor/user-color';
import SheetGrid from './SheetGrid';

import styles from './SheetGrid.module.scss';

const SNAPSHOT_DELAY = 3000;
const SAVING_DURATION = 1500;

const encodeSnapshot = (doc) => {
  const bytes = Y.encodeSnapshot(Y.snapshot(doc));
  let binary = '';

  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }

  return window.btoa(binary);
};

const hasColumns = (data) => !!data && Array.isArray(data.columns) && data.columns.length > 0;

// One co-editing session of a sheet: a Yjs document, its provider and the grid bound to it.
// (The page's `Session` is the model: same snapshot rules.)
const SheetSession = React.memo(
  ({ sheetId, data, canWrite, presenceNode, onSaveStateChange, onReset, onWriteDenied }) => {
    const currentUser = useSelector(selectors.selectCurrentUser);
    const store = useStore();
    const dispatch = useDispatch();

    const [isSynced, setIsSynced] = useState(false);

    const dataRef = useRef(data);
    dataRef.current = data;

    const providerRef = useRef(null);
    const finalSnapshotRef = useRef(null);

    const { doc, awareness, undoManager } = useMemo(() => {
      const nextDoc = new Y.Doc();

      return {
        doc: nextDoc,
        awareness: new Awareness(nextDoc),
        undoManager: createUndoManager(nextDoc),
      };
    }, []);

    useEffect(() => {
      awareness.setLocalStateField('user', {
        id: currentUser.id,
        name: currentUser.name,
        color: getUserColor(currentUser.id),
      });
    }, [awareness, currentUser.id, currentUser.name]);

    // `data` snapshot of the document, sent by writers once idle after any change of the document
    // (their own, or received ones), only when the server has everything (provider settled). It
    // carries the state of the document it was made from: the server drops it when stale.
    useEffect(() => {
      if (!canWrite) {
        return undefined;
      }

      let isReady = false;
      let hasChanges = false;
      let timeout = null;

      const buildSnapshot = () => {
        const nextData = docToSnapshot(doc);

        if (isEqual(nextData, dataRef.current)) {
          return null;
        }

        return {
          data: nextData,
          fromCollab: true,
          docSnapshot: encodeSnapshot(doc),
        };
      };

      const sendSnapshot = () => {
        timeout = null;

        if (!hasChanges || !isReady) {
          return;
        }

        const provider = providerRef.current;

        if (!provider || !provider.isSettled()) {
          timeout = setTimeout(sendSnapshot, SNAPSHOT_DELAY);
          return;
        }

        hasChanges = false;

        const snapshot = buildSnapshot();

        if (snapshot) {
          dispatch(entryActions.updateSheet(sheetId, snapshot));
        }
      };

      const scheduleSnapshot = () => {
        hasChanges = true;

        clearTimeout(timeout);
        timeout = setTimeout(sendSnapshot, SNAPSHOT_DELAY);
      };

      const handleUpdate = () => {
        if (isReady) {
          scheduleSnapshot();
        }
      };

      const handleSynced = (event) => {
        if (isReady || (event && event.isInitialized)) {
          // Rejoined (or just initialized): the server may miss the current data
          scheduleSnapshot();
        }

        isReady = true;
      };

      doc.on('update', handleUpdate);
      doc.on('sheetSynced', handleSynced);

      return () => {
        doc.off('update', handleUpdate);
        doc.off('sheetSynced', handleSynced);

        clearTimeout(timeout);

        finalSnapshotRef.current = hasChanges && isReady ? buildSnapshot() : null;
      };
    }, [sheetId, canWrite, doc, dispatch]);

    // The "Saving" indicator: local edits stay saving for a moment (the provider sends them)
    useEffect(() => {
      let timeout = null;

      const handleUpdate = (_, origin) => {
        if (origin instanceof CollabProvider) {
          return;
        }

        onSaveStateChange('saving');

        clearTimeout(timeout);
        timeout = setTimeout(() => {
          onSaveStateChange('saved');
        }, SAVING_DURATION);
      };

      doc.on('update', handleUpdate);

      return () => {
        doc.off('update', handleUpdate);
        clearTimeout(timeout);
        onSaveStateChange('saved');
      };
    }, [doc, onSaveStateChange]);

    useEffect(() => {
      const provider = new CollabProvider({
        type: 'sheet',
        id: sheetId,
        doc,
        awareness,
        getHeaders: () => ({
          Authorization: `Bearer ${selectors.selectAccessToken(store.getState())}`,
        }),
        onSynced: ({ needsInit }) => {
          let isInitialized = false;

          if (needsInit && canWrite && doc.getArray('columns').length === 0) {
            // First writer of a sheet without a document: build it from an imported CSV, the
            // snapshot of the server, or a blank grid, and push it
            const table = takePendingImport(sheetId);
            let snapshot;

            if (table) {
              snapshot = tableToSnapshot(table);
            } else if (hasColumns(dataRef.current)) {
              snapshot = dataRef.current;
            } else {
              snapshot = createBlankSnapshot();
            }

            buildDocFromSnapshot(doc, snapshot);
            undoManager.clear();
            isInitialized = true;
          }

          doc.emit('sheetSynced', [{ isInitialized }]);
          setIsSynced(true);
        },
        onWriteDenied,
        onReset,
      });

      providerRef.current = provider;
      provider.start();

      return () => {
        const finalSnapshot = finalSnapshotRef.current;
        finalSnapshotRef.current = null;

        providerRef.current = null;

        provider.destroy().then((isAcknowledged) => {
          if (isAcknowledged && finalSnapshot) {
            dispatch(entryActions.updateSheet(sheetId, finalSnapshot));
          }
        });
      };
    }, [sheetId, canWrite, doc, awareness, undoManager, store, dispatch, onReset, onWriteDenied]);

    useEffect(
      () => () => {
        undoManager.destroy();
        awareness.destroy();
        doc.destroy();
      },
      [doc, awareness, undoManager],
    );

    if (!isSynced) {
      return (
        <div className={styles.loaderWrapper}>
          <Loader active inverted size="small" />
        </div>
      );
    }

    return (
      <SheetGrid
        sheetId={sheetId}
        doc={doc}
        awareness={awareness}
        undoManager={undoManager}
        canWrite={canWrite}
        presenceNode={presenceNode}
      />
    );
  },
);

SheetSession.propTypes = {
  sheetId: PropTypes.string.isRequired,
  data: PropTypes.object, // eslint-disable-line react/forbid-prop-types
  canWrite: PropTypes.bool.isRequired,
  presenceNode: PropTypes.object, // eslint-disable-line react/forbid-prop-types
  onSaveStateChange: PropTypes.func.isRequired,
  onReset: PropTypes.func.isRequired,
  onWriteDenied: PropTypes.func.isRequired,
};

SheetSession.defaultProps = {
  data: null,
  presenceNode: null,
};

export default SheetSession;
