/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Icon } from 'semantic-ui-react';

import styles from './JumpToBottomButton.module.scss';

const THRESHOLD = 80;

// Floats over the bottom right of a scroll container; the parent must be positioned
const JumpToBottomButton = React.memo(({ scrollerRef }) => {
  const [t] = useTranslation();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const element = scrollerRef.current;

    const update = () => {
      setIsVisible(element.scrollHeight - element.scrollTop - element.clientHeight > THRESHOLD);
    };

    // The content grows as it loads and is edited, without any scroll event
    const observer = new ResizeObserver(update);
    [element, ...element.children].forEach((node) => observer.observe(node));

    element.addEventListener('scroll', update, { passive: true });
    update();

    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', update);
    };
  }, [scrollerRef]);

  const handleClick = useCallback(() => {
    const element = scrollerRef.current;

    element.scrollTo({
      top: element.scrollHeight,
      behavior: 'smooth',
    });
  }, [scrollerRef]);

  if (!isVisible) {
    return null;
  }

  return (
    <button
      type="button"
      title={t('action.jumpToBottom')}
      aria-label={t('action.jumpToBottom')}
      className={styles.button}
      onClick={handleClick}
    >
      <Icon fitted name="arrow down" />
    </button>
  );
});

JumpToBottomButton.propTypes = {
  scrollerRef: PropTypes.shape({
    current: PropTypes.instanceOf(Element),
  }).isRequired,
};

export default JumpToBottomButton;
