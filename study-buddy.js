// Keep the original Worker as the owner of room data, accounts and assets.
export default {
  fetch(request, env) {
    return env.GAME.fetch(request);
  },
};
