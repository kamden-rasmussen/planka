/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import Config from '../constants/Config';

// Downloads GET /api/sheets/:id/export.csv. The API only accepts the access token in the
// Authorization header, so a plain link cannot be used: fetch it and save the blob.
export const downloadSheetCsv = async (sheetId, accessToken, fallbackName = 'sheet') => {
  const response = await fetch(`${Config.BASE_PATH}/api/sheets/${sheetId}/export.csv`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Export failed (${response.status})`);
  }

  let filename = `${fallbackName}.csv`;
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(disposition);

  if (match) {
    try {
      filename = decodeURIComponent(match[1] || match[2]);
    } catch {
      filename = match[1] || match[2];
    }
  }

  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export default downloadSheetCsv;
