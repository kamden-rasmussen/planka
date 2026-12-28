/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Links in content written by others may only be web, mail, telephone or relative ones

const SAFE_SCHEMES = new Set(['http', 'https', 'mailto', 'tel']);
const SCRIPT_SCHEMES = new Set(['javascript', 'vbscript', 'data']);

// Browsers ignore control characters and spaces around (and tabs and line breaks inside) a scheme
const IGNORED_CHARACTERS = /[\u0000- \u007f-\u009f]/g; // eslint-disable-line no-control-regex

// The scheme in lower case, '' for a relative URL. `value` is converted as setAttribute does it.
export const getUrlScheme = (value) => {
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(String(value).replace(IGNORED_CHARACTERS, ''));
  return match ? match[1].toLowerCase() : '';
};

export const isSafeUrl = (value) => {
  if (value === null || value === undefined) {
    return false;
  }

  const scheme = getUrlScheme(value);
  return scheme === '' || SAFE_SCHEMES.has(scheme);
};

export const isScriptUrl = (value) => SCRIPT_SCHEMES.has(getUrlScheme(value));
