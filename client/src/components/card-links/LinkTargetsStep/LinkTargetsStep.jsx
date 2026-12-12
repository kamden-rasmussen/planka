/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, Icon, Loader } from 'semantic-ui-react';
import { Input, Popup } from '../../../lib/custom-ui';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import { useField, useNestedRef } from '../../../hooks';
import { CardLinkIcons } from '../CardLinks/CardLinks';

import styles from './LinkTargetsStep.module.scss';

// Picks the pages and sheets of the card's project to link: a click links or unlinks at once
const LinkTargetsStep = React.memo(({ cardId, onBack }) => {
  const selectCardById = useMemo(() => selectors.makeSelectCardById(), []);
  const selectCardLinksByCardId = useMemo(() => selectors.makeSelectCardLinksByCardId(), []);

  const card = useSelector((state) => selectCardById(state, cardId));
  const board = useSelector(selectors.selectCurrentBoard);
  const cardLinks = useSelector((state) => selectCardLinksByCardId(state, cardId));
  const targets = useSelector((state) =>
    selectors.selectLinkTargetsByProjectId(state, board.projectId),
  );
  const isPagesFetched = useSelector(selectors.selectIsPagesFetched);
  const isSheetsFetched = useSelector(selectors.selectIsSheetsFetched);

  const dispatch = useDispatch();
  const [t] = useTranslation();

  const [search, handleSearchChange] = useField('');
  const cleanSearch = useMemo(() => search.trim().toLowerCase(), [search]);

  const [searchFieldRef, handleSearchFieldRef] = useNestedRef('inputRef');

  const linkByKey = useMemo(
    () =>
      Object.fromEntries(
        cardLinks.map((cardLink) => [
          cardLink.pageId ? `page:${cardLink.pageId}` : `sheet:${cardLink.sheetId}`,
          cardLink,
        ]),
      ),
    [cardLinks],
  );

  const filteredTargets = useMemo(
    () =>
      cleanSearch
        ? targets.filter((target) =>
            [...target.path, target.name].join(' / ').toLowerCase().includes(cleanSearch),
          )
        : targets,
    [targets, cleanSearch],
  );

  const groups = useMemo(
    () =>
      ['page', 'sheet']
        .map((type) => ({
          type,
          items: filteredTargets.filter((target) => target.type === type),
        }))
        .filter(({ items }) => items.length > 0),
    [filteredTargets],
  );

  useEffect(() => {
    // Pages and sheets are only fetched once their app is opened
    if (!isPagesFetched) {
      dispatch(entryActions.fetchPages());
    }

    if (!isSheetsFetched) {
      dispatch(entryActions.fetchSheets());
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    searchFieldRef.current.focus({
      preventScroll: true,
    });
  }, [searchFieldRef]);

  const handleTargetClick = useCallback(
    (target) => {
      const cardLink = linkByKey[`${target.type}:${target.id}`];

      if (cardLink) {
        if (cardLink.isPersisted) {
          dispatch(entryActions.deleteCardLink(cardLink.id));
        }

        return;
      }

      dispatch(
        entryActions.createCardLink(
          cardId,
          target.type === 'page' ? { pageId: target.id } : { sheetId: target.id },
          {
            name: target.name,
            path: target.path,
          },
        ),
      );
    },
    [cardId, linkByKey, dispatch],
  );

  const handleNewPageClick = useCallback(() => {
    dispatch(
      entryActions.createPage(board.projectId, {
        cardId,
        name: card.name,
        boardId: board.id,
      }),
    );
  }, [cardId, card.name, board.id, board.projectId, dispatch]);

  const isFetching = !isPagesFetched || !isSheetsFetched;

  return (
    <>
      <Popup.Header onBack={onBack}>
        {t('common.linkPagesAndSheets', {
          context: 'title',
        })}
      </Popup.Header>
      <Popup.Content>
        <Input
          fluid
          ref={handleSearchFieldRef}
          value={search}
          placeholder={t('common.searchPagesAndSheets')}
          maxLength={128}
          icon="search"
          onChange={handleSearchChange}
        />
        <div className={styles.items}>
          {groups.map(({ type, items }) => (
            <div key={type}>
              <div className={styles.groupTitle}>{t(`common.${type}s`)}</div>
              {items.map((target) => {
                const isLinked = !!linkByKey[`${target.type}:${target.id}`];

                return (
                  <button
                    key={target.id}
                    type="button"
                    className={classNames(styles.item, isLinked && styles.itemLinked)}
                    onClick={() => handleTargetClick(target)}
                  >
                    <Icon name={CardLinkIcons[target.type]} className={styles.itemIcon} />
                    <span className={styles.itemText}>
                      {target.path.length > 0 && (
                        <span className={styles.itemPath}>{target.path.join(' / ')} / </span>
                      )}
                      {target.name}
                    </span>
                    {isLinked && <Icon name="check" className={styles.itemCheck} />}
                  </button>
                );
              })}
            </div>
          ))}
          {isFetching && targets.length === 0 && <Loader active inline="centered" size="small" />}
          {!isFetching && targets.length === 0 && (
            <div className={styles.empty}>{t('common.noPagesOrSheetsToLink')}</div>
          )}
        </div>
        <Button
          fluid
          content={t('action.newPageForThisCard')}
          icon="plus"
          className={styles.addButton}
          onClick={handleNewPageClick}
        />
      </Popup.Content>
    </>
  );
});

LinkTargetsStep.propTypes = {
  cardId: PropTypes.string.isRequired,
  onBack: PropTypes.func,
};

LinkTargetsStep.defaultProps = {
  onBack: undefined,
};

export default LinkTargetsStep;
