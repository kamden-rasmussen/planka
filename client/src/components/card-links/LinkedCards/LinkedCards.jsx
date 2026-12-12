/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from 'semantic-ui-react';

import selectors from '../../../selectors';
import api from '../../../api';
import Paths from '../../../constants/Paths';

import styles from './LinkedCards.module.scss';

// The cards a page or sheet is linked to (those the current user can see), each opening the card
const LinkedCards = React.memo(({ type, id }) => {
  const accessToken = useSelector(selectors.selectAccessToken);

  const [items, setItems] = useState([]);

  const [t] = useTranslation();

  useEffect(() => {
    let isActive = true;

    const getLinkedCards = type === 'page' ? api.getPageLinkedCards : api.getSheetLinkedCards;

    getLinkedCards(id, {
      Authorization: `Bearer ${accessToken}`,
    })
      .then(({ items: cards, included: { lists, boards } }) => {
        if (!isActive) {
          return;
        }

        const listById = Object.fromEntries(lists.map((list) => [list.id, list]));
        const boardById = Object.fromEntries(boards.map((board) => [board.id, board]));

        setItems(
          cards.map((card) => ({
            id: card.id,
            name: card.name,
            listName: listById[card.listId] && listById[card.listId].name,
            boardName: boardById[card.boardId] && boardById[card.boardId].name,
          })),
        );
      })
      .catch(() => {
        if (isActive) {
          setItems([]);
        }
      });

    return () => {
      isActive = false;
    };
  }, [type, id, accessToken]);

  if (items.length === 0) {
    return null;
  }

  return (
    <span className={styles.wrapper}>
      <Icon name="linkify" className={styles.icon} />
      {t('common.linkedCards')}:
      {items.map((item) => (
        <Link
          key={item.id}
          to={Paths.CARDS.replace(':id', item.id)}
          title={[item.boardName, item.listName].filter(Boolean).join(' · ')}
          className={styles.card}
        >
          {item.name}
        </Link>
      ))}
    </span>
  );
});

LinkedCards.propTypes = {
  type: PropTypes.oneOf(['page', 'sheet']).isRequired,
  id: PropTypes.string.isRequired,
};

export default LinkedCards;
