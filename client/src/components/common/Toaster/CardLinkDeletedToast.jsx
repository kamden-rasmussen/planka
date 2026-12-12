/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback } from 'react';
import PropTypes from 'prop-types';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import { Button, Icon, Message } from 'semantic-ui-react';

import entryActions from '../../../entry-actions';

import styles from './EmptyTrashToast.module.scss';

const CardLinkDeletedToast = React.memo(({ id, cardLink }) => {
  const dispatch = useDispatch();
  const [t] = useTranslation();

  const handleUndoClick = useCallback(() => {
    dispatch(
      entryActions.createCardLink(
        cardLink.cardId,
        cardLink.pageId ? { pageId: cardLink.pageId } : { sheetId: cardLink.sheetId },
        cardLink.target,
      ),
    );

    toast.dismiss(id);
  }, [id, cardLink, dispatch]);

  return (
    <Message visible size="tiny">
      <Icon name="unlink" />
      {t('common.unlinked')}
      <Button
        content={t('action.undo')}
        icon="undo"
        size="mini"
        className={styles.button}
        onClick={handleUndoClick}
      />
    </Message>
  );
});

CardLinkDeletedToast.propTypes = {
  id: PropTypes.string.isRequired,
  cardLink: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
};

export default CardLinkDeletedToast;
