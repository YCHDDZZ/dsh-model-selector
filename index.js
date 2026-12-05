/**
 * dsh-model-selector — Host half of the two-level model picker bundle.
 *
 * The picker runs entirely in the browser client (see `client.js`), which reads
 * the shared Host-generation model catalog through `ctx.remote.session` and
 * submits selections through the same `session.selectModel` route the built-in
 * picker uses. The Host plugin only has to exist so the bundle can carry the
 * client artifact; the actual UI work happens in the Client module.
 */
export function apply() {}