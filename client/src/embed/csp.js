/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// The embedded page runs only the app's own files and talks only to its server. Inserted when the
// page starts: a policy added this way is enforced from then on. The app's injected scripts are not
// subject to it.

export const getContentSecurityPolicy = ({ protocol, host }) => {
  const socketOrigin = `${protocol === 'https:' ? 'wss:' : 'ws:'}//${host}`;

  return [
    "script-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    `connect-src 'self' ${socketOrigin}`,
  ].join('; ');
};

export const installContentSecurityPolicy = ({ document, location }) => {
  const meta = document.createElement('meta');
  meta.httpEquiv = 'Content-Security-Policy';
  meta.content = getContentSecurityPolicy(location);
  document.head.appendChild(meta);
};
