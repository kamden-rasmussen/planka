/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { attr, fk } from 'redux-orm';

import BaseModel from './BaseModel';
import ActionTypes from '../constants/ActionTypes';

// A page or sheet linked to a card. `target` is the summary sent by the server ({ name, path }),
// kept up to date by the page and sheet events the current user receives.
export default class extends BaseModel {
  static modelName = 'CardLink';

  static fields = {
    id: attr(),
    pageId: attr(),
    sheetId: attr(),
    target: attr(),
    createdAt: attr({
      getDefault: () => new Date(),
    }),
    cardId: fk({
      to: 'Card',
      as: 'card',
      relatedName: 'links',
    }),
  };

  static reducer({ type, payload }, CardLink) {
    switch (type) {
      case ActionTypes.CARD_LINKS_LOAD: {
        const cardIds = new Set(payload.cardIds);

        CardLink.all()
          .filter((cardLink) => cardIds.has(cardLink.cardId))
          .delete();

        payload.cardLinks.forEach((cardLink) => {
          CardLink.upsert(cardLink);
        });

        break;
      }
      case ActionTypes.CARD_LINK_CREATE:
      case ActionTypes.CARD_LINK_CREATE_HANDLE:
      case ActionTypes.CARD_LINK_DELETE__FAILURE:
        CardLink.upsert(payload.cardLink);

        break;
      case ActionTypes.CARD_LINK_CREATE__SUCCESS:
        CardLink.withId(payload.localId).delete();
        CardLink.upsert(payload.cardLink);

        break;
      case ActionTypes.CARD_LINK_CREATE__FAILURE:
        CardLink.withId(payload.localId).delete();

        break;
      case ActionTypes.CARD_LINK_DELETE: {
        const cardLinkModel = CardLink.withId(payload.id);

        if (cardLinkModel) {
          cardLinkModel.delete();
        }

        break;
      }
      case ActionTypes.CARD_LINK_DELETE__SUCCESS:
      case ActionTypes.CARD_LINK_DELETE_HANDLE: {
        const cardLinkModel = CardLink.withId(payload.cardLink.id);

        if (cardLinkModel) {
          cardLinkModel.delete();
        }

        break;
      }
      case ActionTypes.PAGE_UPDATE__SUCCESS:
      case ActionTypes.PAGE_UPDATE_HANDLE:
        if (payload.page.name !== undefined) {
          CardLink.all()
            .filter({ pageId: payload.page.id })
            .toModelArray()
            .forEach((cardLinkModel) => {
              cardLinkModel.update({
                target: {
                  ...cardLinkModel.target,
                  name: payload.page.name,
                },
              });
            });
        }

        break;
      case ActionTypes.SHEET_UPDATE__SUCCESS:
      case ActionTypes.SHEET_UPDATE_HANDLE:
        if (payload.sheet.name !== undefined) {
          CardLink.all()
            .filter({ sheetId: payload.sheet.id })
            .toModelArray()
            .forEach((cardLinkModel) => {
              cardLinkModel.update({
                target: {
                  ...cardLinkModel.target,
                  name: payload.sheet.name,
                },
              });
            });
        }

        break;
      case ActionTypes.PAGE_DELETE__SUCCESS:
      case ActionTypes.PAGE_DELETE_HANDLE:
        CardLink.all().filter({ pageId: payload.page.id }).delete();

        break;
      case ActionTypes.SHEET_DELETE__SUCCESS:
      case ActionTypes.SHEET_DELETE_HANDLE:
        CardLink.all().filter({ sheetId: payload.sheet.id }).delete();

        break;
      default:
    }
  }
}
