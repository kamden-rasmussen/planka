/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Modal } from 'semantic-ui-react';

import entryActions from '../../../entry-actions';
import selectors from '../../../selectors';

import styles from './NewPageModal.module.scss';

const BLANK = 'blank';

/*
 * Creates a root page: a title, the project and board it is filed under, and optionally an
 * existing root page of that project to copy.
 */
const NewPageModal = React.memo(({ projects, defaultProjectId, onClose }) => {
  const dispatch = useDispatch();
  const [t] = useTranslation();

  const titleRef = useRef(null);

  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState(defaultProjectId || (projects[0] && projects[0].id));
  const [boardId, setBoardId] = useState('');
  const [templateId, setTemplateId] = useState(BLANK);
  const [boardMembersCanWrite, setBoardMembersCanWrite] = useState(true);

  const users = useSelector(selectors.selectUsers);

  const project = useMemo(
    () => projects.find((projectItem) => projectItem.id === projectId),
    [projects, projectId],
  );

  const handleProjectChange = useCallback((event) => {
    setProjectId(event.target.value);
    setBoardId('');
    setTemplateId(BLANK);
  }, []);

  const handleSubmit = useCallback(
    (event) => {
      event.preventDefault();

      const cleanName = name.trim();

      if (!cleanName) {
        titleRef.current.focus();
        return;
      }

      const data = {
        name: cleanName,
      };

      if (boardId) {
        data.boardId = boardId;
        data.boardMembersCanWrite = boardMembersCanWrite;
      }

      if (templateId !== BLANK) {
        data.templatePageId = templateId;
      }

      dispatch(entryActions.createPage(projectId, data));
      onClose();
    },
    [name, boardId, boardMembersCanWrite, templateId, projectId, onClose, dispatch],
  );

  useEffect(() => {
    titleRef.current.focus();
  }, []);

  const templates = project ? project.templates : [];

  // Who gets access by default: the members of the chosen board
  const chosenBoard = project && project.boards.find((boardItem) => boardItem.id === boardId);

  const boardMemberNames = chosenBoard
    ? chosenBoard.memberUserIds
        .map((userId) => users.find((user) => user.id === userId))
        .filter(Boolean)
        .map((user) => user.name)
    : [];

  const getBoardName = (id) => {
    const board = project && project.boards.find((boardItem) => boardItem.id === id);
    return board ? board.name : null;
  };

  return (
    <Modal open basic size="tiny" className={styles.modal} onClose={onClose}>
      <form
        role="dialog"
        aria-label={t('action.newPage')}
        className={styles.form}
        onSubmit={handleSubmit}
      >
        <h2 className={styles.heading}>{t('action.newPage')}</h2>
        <label htmlFor="new-page-title" className={styles.label}>
          {t('common.title')}
          <input
            id="new-page-title"
            ref={titleRef}
            value={name}
            maxLength={1024}
            className={styles.input}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className={styles.row}>
          <label htmlFor="new-page-project" className={styles.label}>
            {t('common.project')}
            <select
              id="new-page-project"
              value={projectId}
              className={styles.select}
              onChange={handleProjectChange}
            >
              {projects.map((projectItem) => (
                <option key={projectItem.id} value={projectItem.id}>
                  {projectItem.name || t('common.unknownProject')}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="new-page-board" className={styles.label}>
            {t('common.board')}
            <select
              id="new-page-board"
              value={boardId}
              className={styles.select}
              onChange={(event) => setBoardId(event.target.value)}
            >
              {project &&
                project.boards.map((board) => (
                  <option key={board.id} value={board.id}>
                    {board.name}
                  </option>
                ))}
              <option value="">{t('common.generalNoBoard')}</option>
            </select>
          </label>
        </div>
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>{t('common.startFrom')}</legend>
          <div className={styles.templates}>
            {[{ id: BLANK, name: t('common.blankPage') }, ...templates].map((template) => (
              <label
                key={template.id}
                htmlFor={`new-page-template-${template.id}`}
                className={classNames(
                  styles.template,
                  template.id === templateId && styles.templateActive,
                )}
              >
                <input
                  id={`new-page-template-${template.id}`}
                  type="radio"
                  name="template"
                  checked={template.id === templateId}
                  onChange={() => setTemplateId(template.id)}
                />
                <span className={styles.templateName}>{template.name}</span>
                {template.boardId && getBoardName(template.boardId) && (
                  <span className={styles.templateBoard}>{getBoardName(template.boardId)}</span>
                )}
              </label>
            ))}
          </div>
        </fieldset>
        {chosenBoard ? (
          <div className={styles.access}>
            <label htmlFor="new-page-board-access" className={styles.accessToggle}>
              <input
                id="new-page-board-access"
                type="checkbox"
                checked={boardMembersCanWrite}
                onChange={(event) => setBoardMembersCanWrite(event.target.checked)}
              />
              {t('common.newPageEveryoneOnBoardCanEdit', { board: chosenBoard.name })}
            </label>
            {boardMembersCanWrite && boardMemberNames.length > 0 && (
              <p className={styles.accessMemo}>
                {t('common.newPageBoardMembers', { names: boardMemberNames.join(', ') })}
              </p>
            )}
          </div>
        ) : (
          <p className={styles.note}>{t('common.newPageOnlyYou')}</p>
        )}
        <p className={styles.note}>{t('common.youWillOwnThisPage')}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.cancelButton} onClick={onClose}>
            {t('action.cancel')}
          </button>
          <button type="submit" className={styles.submitButton}>
            {t('action.createPage')}
          </button>
        </div>
      </form>
    </Modal>
  );
});

NewPageModal.propTypes = {
  projects: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      name: PropTypes.string,
      boards: PropTypes.array.isRequired, // eslint-disable-line react/forbid-prop-types
      templates: PropTypes.array.isRequired, // eslint-disable-line react/forbid-prop-types
    }),
  ).isRequired,
  defaultProjectId: PropTypes.string,
  onClose: PropTypes.func.isRequired,
};

NewPageModal.defaultProps = {
  defaultProjectId: undefined,
};

export default NewPageModal;
