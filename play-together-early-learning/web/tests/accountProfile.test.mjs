import assert from "node:assert/strict";
import { test } from "node:test";
import { createAuthController } from "../src/services/authController.ts";

test("display name changes update authenticated context without unmounting forms or resurrecting a logged out user", async () => {
  const user = { id: "alice", username: "alice", display_name: "旧名字", role: "member", created_at: "2026-12-10" };
  const controller = createAuthController({
    api: {
      getAuthStatus: async () => ({ authenticated: false, user: null, hasUsers: true, required: true, inviteRequired: true }),
      getMe: async () => ({ user, quota: null }),
      loginAccount: async () => ({ user, authenticated: true }),
      registerAccount: async () => ({ user, authenticated: true }),
      logoutAccount: async () => ({ authenticated: false }),
    },
    onApplyUserScope: () => {}, onStopMedia: () => {}, onClearAudioCache: () => {}, onClearUserCaches: () => {},
  });
  await controller.login("alice", "password");
  controller.updateUser({ ...user, display_name: "新名字" });
  assert.equal(controller.getState().user.display_name, "新名字");
  assert.equal(controller.getState().authStatus.user.display_name, "新名字");
  assert.equal(controller.getState().loading, false);
  controller.updateUser({ ...user, id: "bob", display_name: "其他人" });
  assert.equal(controller.getState().user.display_name, "新名字");
  await controller.logout();
  controller.updateUser({ ...user, display_name: "迟到的响应" });
  assert.equal(controller.getState().user, null);
});
