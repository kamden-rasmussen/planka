/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from 'semantic-ui-react';
import { usePopup } from '../../../lib/popup';

import styles from './AppTopBar.module.scss';

// Opens `Step` (a popup step component) with `stepProps` from its button
const ShareButton = React.memo(({ Step, stepProps }) => {
  const [t] = useTranslation();
  const Popup = usePopup(Step, {
    position: 'bottom right',
  });

  return (
    // eslint-disable-next-line react/jsx-props-no-spreading
    <Popup {...stepProps}>
      <button type="button" className={styles.shareButton}>
        <Icon fitted name="user plus" />
        {t('action.share')}
      </button>
    </Popup>
  );
});

ShareButton.propTypes = {
  Step: PropTypes.elementType.isRequired,
  stepProps: PropTypes.object, // eslint-disable-line react/forbid-prop-types
};

ShareButton.defaultProps = {
  stepProps: {},
};

const MoreButton = React.memo(({ Step, stepProps }) => {
  const [t] = useTranslation();
  const Popup = usePopup(Step, {
    position: 'bottom right',
  });

  return (
    // eslint-disable-next-line react/jsx-props-no-spreading
    <Popup {...stepProps}>
      <button type="button" aria-label={t('action.more')} className={styles.moreButton}>
        <Icon fitted name="ellipsis horizontal" />
      </button>
    </Popup>
  );
});

MoreButton.propTypes = {
  Step: PropTypes.elementType.isRequired,
  stepProps: PropTypes.object, // eslint-disable-line react/forbid-prop-types
};

MoreButton.defaultProps = {
  stepProps: {},
};

// A plain action button in the bar's style (for `actions`)
function BarButton({ children, ...props }) {
  return (
    // eslint-disable-next-line react/jsx-props-no-spreading
    <button type="button" {...props} className={styles.button}>
      {children}
    </button>
  );
}

BarButton.propTypes = {
  children: PropTypes.node.isRequired,
};

// An icon button in the bar's style (for `actions`), highlighted when `isActive`
function BarIconButton({ icon, label, isActive, ...props }) {
  return (
    <button
      type="button"
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...props}
      aria-label={label}
      title={label}
      className={classNames(styles.moreButton, isActive && styles.iconButtonActive)}
    >
      <Icon fitted name={icon} />
    </button>
  );
}

BarIconButton.propTypes = {
  icon: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  isActive: PropTypes.bool,
};

BarIconButton.defaultProps = {
  isActive: false,
};

// A breadcrumb item, a link when it has `to`
function Crumb({ to, className, children }) {
  return to ? (
    <Link to={to} className={classNames(styles.crumb, styles.crumbLink, className)}>
      {children}
    </Link>
  ) : (
    <span className={classNames(styles.crumb, className)}>{children}</span>
  );
}

Crumb.propTypes = {
  to: PropTypes.string,
  className: PropTypes.string,
  children: PropTypes.node.isRequired,
};

Crumb.defaultProps = {
  to: undefined,
  className: undefined,
};

/*
 * The top bar of the app pages (Pages, Sheets, ...): optional drawer button, breadcrumb
 * (Project / Board / ancestors... / current), save state, presence, custom actions, Share and More.
 *
 * - breadcrumb: { projectName, projectTo, boardName, boardTo, ancestors: [{ id, name, to }],
 *   currentName } (`projectTo` / `boardTo`: optional links of the project and board crumbs)
 * - drawer: { controls, label, isOpened, onToggle } (omit when there is no drawer)
 * - actions: nodes shown before Share (use AppTopBar.Button / AppTopBar.IconButton for the bar's
 *   style)
 * - share: { Step, stepProps } (omit to hide Share): Step is the popup step, e.g.
 *   PagePermissionsStep; it is given stepProps
 * - more: { Step, stepProps } (omit to hide the More menu)
 */
const AppTopBar = React.memo(
  ({ breadcrumb, drawer, saveState, saveStateTestId, presenceRef, actions, share, more }) => {
    const [t] = useTranslation();

    return (
      <div className={styles.wrapper}>
        {drawer && (
          <button
            type="button"
            aria-controls={drawer.controls}
            aria-expanded={drawer.isOpened}
            aria-label={drawer.label}
            className={styles.drawerButton}
            onClick={drawer.onToggle}
          >
            <Icon fitted name="columns" />
          </button>
        )}
        <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
          <Crumb to={breadcrumb.projectTo} className={styles.crumbProject}>
            {breadcrumb.projectName || t('common.unknownProject')}
          </Crumb>
          <span className={classNames(styles.separator, styles.crumbProject)}>/</span>
          <Crumb to={breadcrumb.boardTo}>{breadcrumb.boardName || t('common.general')}</Crumb>
          {(breadcrumb.ancestors || []).map((ancestor) => (
            <React.Fragment key={ancestor.id}>
              <span className={styles.separator}>/</span>
              <Link to={ancestor.to} className={styles.crumb}>
                {ancestor.name}
              </Link>
            </React.Fragment>
          ))}
          <span className={styles.separator}>/</span>
          <span aria-current="page" className={classNames(styles.crumb, styles.crumbCurrent)}>
            {breadcrumb.currentName}
          </span>
        </nav>
        <span className={styles.saveState} role="status" data-testid={saveStateTestId}>
          {saveState === 'saving' ? t('common.saving') : t('common.saved')}
        </span>
        <div className={styles.spacer} />
        <div ref={presenceRef} className={styles.presence} />
        {actions}
        {share && <ShareButton Step={share.Step} stepProps={share.stepProps} />}
        {more && <MoreButton Step={more.Step} stepProps={more.stepProps} />}
      </div>
    );
  },
);

const StepPropType = PropTypes.shape({
  Step: PropTypes.elementType.isRequired,
  stepProps: PropTypes.object, // eslint-disable-line react/forbid-prop-types
});

AppTopBar.propTypes = {
  breadcrumb: PropTypes.shape({
    projectName: PropTypes.string,
    projectTo: PropTypes.string,
    boardName: PropTypes.string,
    boardTo: PropTypes.string,
    ancestors: PropTypes.arrayOf(
      PropTypes.shape({ id: PropTypes.string, name: PropTypes.string, to: PropTypes.string }),
    ),
    currentName: PropTypes.string.isRequired,
  }).isRequired,
  drawer: PropTypes.shape({
    controls: PropTypes.string,
    label: PropTypes.string,
    isOpened: PropTypes.bool,
    onToggle: PropTypes.func,
  }),
  saveState: PropTypes.oneOf(['saved', 'saving']).isRequired,
  saveStateTestId: PropTypes.string,
  presenceRef: PropTypes.func.isRequired,
  actions: PropTypes.node,
  share: StepPropType,
  more: StepPropType,
};

AppTopBar.defaultProps = {
  drawer: undefined,
  saveStateTestId: undefined,
  actions: null,
  share: undefined,
  more: undefined,
};

AppTopBar.Button = BarButton;
AppTopBar.IconButton = BarIconButton;

export default AppTopBar;
