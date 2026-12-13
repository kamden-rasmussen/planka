/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}/edit-subscription:
 *   put:
 *     summary: Set edit notification switch of sheet
 *     description: Turns the current user's edit notifications of the sheet on or off. Notifications are sent once an editing session has been idle for the instance setting editNotificationIdleMinutes, only to users who can read the sheet, never to the editor. Requires read access.
 *     tags:
 *       - Sheets
 *     operationId: updateSheetEditSubscription
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet (a tab answers for its sheet)
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - isSubscribed
 *             properties:
 *               isSubscribed:
 *                 type: boolean
 *                 description: Whether to get edit notifications of the sheet
 *                 example: true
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

const { makeUpdateAction } = require('../../../utils/edit-subscription-actions');

module.exports = makeUpdateAction('sheet');
