/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import debounce from "lodash/debounce";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import PropTypes from "prop-types";
import { useDispatch, useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { Loader } from "semantic-ui-react";
import { Input, Popup } from "../../../lib/custom-ui";

import selectors from "../../../selectors";
import { useField, useNestedRef } from "../../../hooks";
import User from "../../board-memberships/BoardMemberships/AddStep/User";

import styles from "./AddStep.module.scss";

const SEARCH_DEBOUNCE = 300;

// Picks a user (used to grant access and to transfer the ownership). The candidates are searched
// on the server (only the users related to the object can be found, unless the user is an admin).
const AddStep = React.memo(
  ({
    objectId,
    adapter,
    title,
    excludedUserIds,
    activeUserIds,
    onSelect,
    onBack,
  }) => {
    const accessToken = useSelector(selectors.selectAccessToken);

    const dispatch = useDispatch();
    const [t] = useTranslation();
    const [search, handleSearchChange] = useField("");
    const [foundUsers, setFoundUsers] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [hasFailed, setHasFailed] = useState(false);
    const lastRequestIdRef = useRef(0);

    const fetchUsers = useMemo(
      () =>
        debounce(async (nextSearch) => {
          lastRequestIdRef.current += 1;
          const requestId = lastRequestIdRef.current;

          let items;
          try {
            ({ items } = await adapter.searchShareableUsers(
              objectId,
              nextSearch.trim(),
              {
                Authorization: `Bearer ${accessToken}`,
              },
            ));
          } catch {
            if (requestId === lastRequestIdRef.current) {
              setHasFailed(true);
              setIsLoading(false);
            }

            return;
          }

          // Ignore the responses of outdated searches
          if (requestId !== lastRequestIdRef.current) {
            return;
          }

          dispatch(adapter.handleShareableUsersFetch(items));

          setFoundUsers(items);
          setHasFailed(false);
          setIsLoading(false);
        }, SEARCH_DEBOUNCE),
      [objectId, adapter, accessToken, dispatch],
    );

    useEffect(() => {
      setIsLoading(true);
      fetchUsers(search);
    }, [fetchUsers, search]);

    useEffect(
      () => () => {
        fetchUsers.cancel();
        lastRequestIdRef.current += 1;
      },
      [fetchUsers],
    );

    const filteredUsers = useMemo(
      () => foundUsers.filter((user) => !excludedUserIds.includes(user.id)),
      [foundUsers, excludedUserIds],
    );

    const [searchFieldRef, handleSearchFieldRef] = useNestedRef("inputRef");

    const handleUserSelect = useCallback(
      (userId) => {
        onSelect(userId);
      },
      [onSelect],
    );

    useEffect(() => {
      if (searchFieldRef.current) {
        searchFieldRef.current.focus({
          preventScroll: true,
        });
      }
    }, [searchFieldRef]);

    return (
      <>
        <Popup.Header onBack={onBack}>
          {t(title, {
            context: "title",
          })}
        </Popup.Header>
        <Popup.Content>
          <Input
            fluid
            ref={handleSearchFieldRef}
            value={search}
            placeholder={t("common.searchUsers")}
            maxLength={128}
            icon="search"
            onChange={handleSearchChange}
          />
          {isLoading && filteredUsers.length === 0 && (
            <Loader active inline="centered" size="small" />
          )}
          {!isLoading && filteredUsers.length === 0 && (
            <div className={styles.empty}>
              {hasFailed
                ? t("common.couldNotLoadUsers")
                : t("common.noUsersFound")}
            </div>
          )}
          {filteredUsers.length > 0 && (
            <div className={styles.users}>
              {filteredUsers.map((user) => (
                <User
                  key={user.id}
                  id={user.id}
                  isActive={activeUserIds.includes(user.id)}
                  onSelect={handleUserSelect}
                />
              ))}
            </div>
          )}
        </Popup.Content>
      </>
    );
  },
);

AddStep.propTypes = {
  objectId: PropTypes.string.isRequired,
  adapter: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  title: PropTypes.string,
  excludedUserIds: PropTypes.arrayOf(PropTypes.string),
  activeUserIds: PropTypes.arrayOf(PropTypes.string),
  onSelect: PropTypes.func.isRequired,
  onBack: PropTypes.func.isRequired,
};

AddStep.defaultProps = {
  title: "common.addMember",
  excludedUserIds: [],
  activeUserIds: [],
};

export default AddStep;
