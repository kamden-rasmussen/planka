/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}/edit-subscription:
 *   get:
 *     summary: Get edit notification switch of sheet
 *     description: Whether the current user gets a notification when someone finishes an editing session on the sheet (or one of its tabs). On by default for the owner and for anyone who has edited it. Requires read access.
 *     tags:
 *       - Sheets
 *     operationId: getSheetEditSubscription
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet (a tab answers for its sheet)
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: The edit notification switch
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *               properties:
 *                 item:
 *                   type: object
 *                   required:
 *                     - sheetId
 *                     - isSubscribed
 *                   properties:
 *                     sheetId:
 *                       type: string
 *                       description: ID of the sheet (not of a tab)
 *                       example: "1357158568008091264"
 *                     isSubscribed:
 *                       type: boolean
 *                       description: Whether the current user gets edit notifications of the sheet
 *                       example: true
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */

const { makeShowAction } = require('../../../utils/edit-subscription-actions');

module.exports = makeShowAction('sheet');
