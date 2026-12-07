/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Modal } from 'semantic-ui-react';

import entryActions from '../../../entry-actions';

import styles from './NewSheetModal.module.scss';

const BLANK = 'blank';

/*
 * Creates a root sheet: a title, the project and board it is filed under, and optionally an
 * existing root sheet of that project to copy.
 */
const NewSheetModal = React.memo(({ projects, defaultProjectId, onClose }) => {
  const dispatch = useDispatch();
  const [t] = useTranslation();

  const titleRef = useRef(null);

  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState(defaultProjectId || (projects[0] && projects[0].id));
  const [boardId, setBoardId] = useState('');
  const [templateId, setTemplateId] = useState(BLANK);

  const project = useMemo(
    () => projects.find((projectItem) => projectItem.id === projectId),
    [projects, projectId],
  );

  const handleProjectChange = useCallback((event) => {
    setProjectId(event.target.value);
    setBoardId('');
    setTemplateId(BLANK);
  }, []);

  const handleSubmit = useCallback(
    (event) => {
      event.preventDefault();

      const cleanName = name.trim();

      if (!cleanName) {
        titleRef.current.focus();
        return;
      }

      const data = {
        name: cleanName,
      };

      if (boardId) {
        data.boardId = boardId;
      }

      if (templateId !== BLANK) {
        data.templateSheetId = templateId;
      }

      dispatch(entryActions.createSheet(projectId, data));
      onClose();
    },
    [name, boardId, templateId, projectId, onClose, dispatch],
  );

  useEffect(() => {
    titleRef.current.focus();
  }, []);

  const templates = project ? project.templates : [];

  const getBoardName = (id) => {
    const board = project && project.boards.find((boardItem) => boardItem.id === id);
    return board ? board.name : null;
  };

  return (
    <Modal open basic size="tiny" className={styles.modal} onClose={onClose}>
      <form
        role="dialog"
        aria-label={t('action.newSheet')}
        className={styles.form}
        onSubmit={handleSubmit}
      >
        <h2 className={styles.heading}>{t('action.newSheet')}</h2>
        <label htmlFor="new-sheet-title" className={styles.label}>
          {t('common.title')}
          <input
            id="new-sheet-title"
            ref={titleRef}
            value={name}
            maxLength={1024}
            className={styles.input}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className={styles.row}>
          <label htmlFor="new-sheet-project" className={styles.label}>
            {t('common.project')}
            <select
              id="new-sheet-project"
              value={projectId}
              className={styles.select}
              onChange={handleProjectChange}
            >
              {projects.map((projectItem) => (
                <option key={projectItem.id} value={projectItem.id}>
                  {projectItem.name || t('common.unknownProject')}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="new-sheet-board" className={styles.label}>
            {t('common.board')}
            <select
              id="new-sheet-board"
              value={boardId}
              className={styles.select}
              onChange={(event) => setBoardId(event.target.value)}
            >
              {project &&
                project.boards.map((board) => (
                  <option key={board.id} value={board.id}>
                    {board.name}
                  </option>
                ))}
              <option value="">{t('common.generalNoBoard')}</option>
            </select>
          </label>
        </div>
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>{t('common.startFrom')}</legend>
          <div className={styles.templates}>
            {[{ id: BLANK, name: t('common.blankSheet') }, ...templates].map((template) => (
              <label
                key={template.id}
                htmlFor={`new-sheet-template-${template.id}`}
                className={classNames(
                  styles.template,
                  template.id === templateId && styles.templateActive,
                )}
              >
                <input
                  id={`new-sheet-template-${template.id}`}
                  type="radio"
                  name="template"
                  checked={template.id === templateId}
                  onChange={() => setTemplateId(template.id)}
                />
                <span className={styles.templateName}>{template.name}</span>
                {template.boardId && getBoardName(template.boardId) && (
                  <span className={styles.templateBoard}>{getBoardName(template.boardId)}</span>
                )}
              </label>
            ))}
          </div>
        </fieldset>
        <p className={styles.note}>{t('common.youWillOwnThisSheet')}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.cancelButton} onClick={onClose}>
            {t('action.cancel')}
          </button>
          <button type="submit" className={styles.submitButton}>
            {t('action.createSheet')}
          </button>
        </div>
      </form>
    </Modal>
  );
});

NewSheetModal.propTypes = {
  projects: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      name: PropTypes.string,
      boards: PropTypes.array.isRequired, // eslint-disable-line react/forbid-prop-types
      templates: PropTypes.array.isRequired, // eslint-disable-line react/forbid-prop-types
    }),
  ).isRequired,
  defaultProjectId: PropTypes.string,
  onClose: PropTypes.func.isRequired,
};

NewSheetModal.defaultProps = {
  defaultProjectId: undefined,
};

export default NewSheetModal;
