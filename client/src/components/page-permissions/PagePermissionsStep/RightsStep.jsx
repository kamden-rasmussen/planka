/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import { Button, Form } from "semantic-ui-react";
import { Popup } from "../../../lib/custom-ui";

import { toggleGrantRight } from "../../../utils/object-permissions";
import RightsCheckboxes from "./RightsCheckboxes";

import styles from "./RightsStep.module.scss";

const RightsStep = React.memo(
  ({ title, buttonContent, hint, withComment, onSelect, onBack, onClose }) => {
    const [t] = useTranslation();

    const [rights, setRights] = useState({
      canRead: true,
      canComment: false,
      canWrite: false,
      canDelete: false,
      isAdmin: false,
    });

    const handleChange = useCallback((key, value) => {
      setRights((prevRights) => toggleGrantRight(prevRights, key, value));
    }, []);

    const handleSubmit = useCallback(() => {
      if (rights.canRead) {
        onSelect(rights);
      }

      onClose();
    }, [rights, onSelect, onClose]);

    return (
      <>
        <Popup.Header onBack={onBack}>
          {t(title, {
            context: "title",
          })}
        </Popup.Header>
        <Popup.Content>
          <Form onSubmit={handleSubmit}>
            <div className={styles.rights}>
              <RightsCheckboxes
                rights={rights}
                withComment={withComment}
                onChange={handleChange}
              />
            </div>
            {hint && <p className={styles.description}>{t(hint)}</p>}
            <Button
              positive
              disabled={!rights.canRead}
              content={t(buttonContent)}
            />
          </Form>
        </Popup.Content>
      </>
    );
  },
);

RightsStep.propTypes = {
  title: PropTypes.string,
  buttonContent: PropTypes.string,
  hint: PropTypes.string,
  withComment: PropTypes.bool,
  onSelect: PropTypes.func.isRequired,
  onBack: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

RightsStep.defaultProps = {
  title: "common.selectPermissions",
  buttonContent: "action.grantAccess",
  hint: null,
  withComment: false,
};

export default RightsStep;
