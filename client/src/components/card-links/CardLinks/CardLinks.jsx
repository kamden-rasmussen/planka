/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import toast from 'react-hot-toast';
import { Button, Icon } from 'semantic-ui-react';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import Paths from '../../../constants/Paths';
import ToastTypes from '../../../constants/ToastTypes';

import styles from './CardLinks.module.scss';

export const CardLinkIcons = {
  page: 'file alternate outline',
  sheet: 'table',
};

// The pages and sheets linked to the card (those the current user can read)
const CardLinks = React.memo(({ cardId, canEdit }) => {
  const selectCardLinksByCardId = useMemo(() => selectors.makeSelectCardLinksByCardId(), []);

  const cardLinks = useSelector((state) => selectCardLinksByCardId(state, cardId));

  const dispatch = useDispatch();
  const [t] = useTranslation();

  const handleUnlinkClick = useCallback(
    (event, cardLink) => {
      event.preventDefault();
      event.stopPropagation();

      dispatch(entryActions.deleteCardLink(cardLink.id));

      toast(
        {
          type: ToastTypes.CARD_LINK_DELETED,
          params: {
            cardLink,
          },
        },
        {
          duration: 5000,
        },
      );
    },
    [dispatch],
  );

  return (
    <div className={styles.items}>
      {cardLinks.map((cardLink) => {
        const type = cardLink.pageId ? 'page' : 'sheet';
        const { name, path } = cardLink.target || {};

        const details = [
          t(`common.${type}`),
          ...(path && path.length > 0 ? [path.join(' / ')] : []),
        ];

        const content = (
          <>
            <Icon name={CardLinkIcons[type]} className={styles.icon} />
            <span className={styles.text}>
              <span className={styles.name}>{name}</span>
              <span className={styles.details}>{details.join(' · ')}</span>
            </span>
            {canEdit && cardLink.isPersisted && (
              <Button
                icon="close"
                title={t('action.unlink')}
                className={styles.unlinkButton}
                onClick={(event) => handleUnlinkClick(event, cardLink)}
              />
            )}
          </>
        );

        if (!cardLink.isPersisted) {
          return (
            <div key={cardLink.id} className={styles.item}>
              {content}
            </div>
          );
        }

        return (
          <Link
            key={cardLink.id}
            to={
              cardLink.pageId
                ? Paths.PAGE.replace(':id', cardLink.pageId)
                : Paths.SHEET.replace(':id', cardLink.sheetId)
            }
            className={styles.item}
          >
            {content}
          </Link>
        );
      })}
    </div>
  );
});

CardLinks.propTypes = {
  cardId: PropTypes.string.isRequired,
  canEdit: PropTypes.bool.isRequired,
};

export default CardLinks;
