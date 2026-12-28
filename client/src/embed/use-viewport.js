/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { useEffect, useState } from 'react';

import { getViewportBox } from './layout';

// The visible viewport (above the keyboard), also set as CSS variables for what is portaled
export default () => {
  const [box, setBox] = useState(() => getViewportBox(window));

  useEffect(() => {
    const { visualViewport } = window;

    const update = () => {
      const nextBox = getViewportBox(window);
      const { style } = document.documentElement;

      style.setProperty('--embed-top', `${nextBox.top}px`);
      style.setProperty('--embed-height', `${nextBox.height}px`);

      setBox((prevBox) =>
        prevBox.top === nextBox.top && prevBox.height === nextBox.height ? prevBox : nextBox,
      );
    };

    update();

    const target = visualViewport || window;
    target.addEventListener('resize', update);
    target.addEventListener('scroll', update);
    window.addEventListener('orientationchange', update);

    return () => {
      target.removeEventListener('resize', update);
      target.removeEventListener('scroll', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return box;
};
