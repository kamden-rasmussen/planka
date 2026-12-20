/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';

import styles from './PageComments.module.scss';

// A new comment on the selected text (or a suggested change to it), or a reply to a thread
const Composer = React.memo(
  ({ quotedText, canSuggest, placeholder, autoFocus, onSubmit, onCancel }) => {
    const [t] = useTranslation();

    const [body, setBody] = useState('');
    const [replacement, setReplacement] = useState('');
    const [isSuggesting, setIsSuggesting] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const canSubmit = isSuggesting ? replacement !== quotedText : !!body.trim();

    const handleSuggestToggle = useCallback(() => {
      setIsSuggesting((prevIsSuggesting) => {
        if (!prevIsSuggesting) {
          setReplacement((prevReplacement) => prevReplacement || quotedText || '');
        }

        return !prevIsSuggesting;
      });
    }, [quotedText]);

    const handleSubmit = useCallback(async () => {
      if (!canSubmit || isSubmitting) {
        return;
      }

      setIsSubmitting(true);

      try {
        const result = await onSubmit({
          body: body.trim(),
          ...(isSuggesting && {
            suggestedText: replacement,
          }),
        });

        if (result !== false) {
          setBody('');
          setReplacement('');
          setIsSuggesting(false);
        }
      } finally {
        setIsSubmitting(false);
      }
    }, [canSubmit, isSubmitting, isSuggesting, body, replacement, onSubmit]);

    const handleKeyDown = useCallback(
      (event) => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          handleSubmit();
        }
      },
      [handleSubmit],
    );

    return (
      <div className={styles.composer}>
        {quotedText && <blockquote className={styles.quote}>{quotedText}</blockquote>}
        {isSuggesting && (
          <textarea
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            rows={3}
            value={replacement}
            placeholder={t('common.suggestionPlaceholder')}
            className={classNames(styles.input, styles.replacement)}
            onChange={(event) => setReplacement(event.target.value)}
            onKeyDown={handleKeyDown}
          />
        )}
        <textarea
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus={autoFocus && !isSuggesting}
          rows={isSuggesting ? 2 : 3}
          value={body}
          placeholder={isSuggesting ? t('common.suggestionNotePlaceholder') : placeholder}
          className={styles.input}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={handleKeyDown}
        />
        <div className={styles.composerActions}>
          {canSuggest && (
            <button
              type="button"
              className={classNames(styles.link, isSuggesting && styles.linkActive)}
              onClick={handleSuggestToggle}
            >
              {t('common.suggestEdit')}
            </button>
          )}
          <span className={styles.spacer} />
          {onCancel && (
            <button type="button" className={styles.link} onClick={onCancel}>
              {t('action.cancel')}
            </button>
          )}
          <button
            type="button"
            disabled={!canSubmit || isSubmitting}
            className={styles.primary}
            onClick={handleSubmit}
          >
            {isSuggesting ? t('common.suggest') : t('common.comment')}
          </button>
        </div>
      </div>
    );
  },
);

Composer.propTypes = {
  quotedText: PropTypes.string,
  canSuggest: PropTypes.bool,
  placeholder: PropTypes.string,
  autoFocus: PropTypes.bool,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func,
};

Composer.defaultProps = {
  quotedText: null,
  canSuggest: false,
  placeholder: undefined,
  autoFocus: false,
  onCancel: undefined,
};

export default Composer;
