import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BOOTSTRAP_BLOCKED_DETAIL,
  resolveAuthGatePresentation,
} from "../src/services/authGateState.ts";

test("remote unconfigured bootstrap shows clear blocked guidance and disables registration", () => {
  const view = resolveAuthGatePresentation({
    required: true,
    authenticated: false,
    hasUsers: false,
    inviteRequired: true,
    bootstrapBlocked: true,
    user: null,
  });

  assert.equal(view.hasUsers, false);
  assert.equal(view.bootstrapBlocked, true);
  assert.equal(view.showInviteInput, false);
  assert.equal(view.registerDisabled, true);
  assert.equal(view.noticeTone, "blocked");
  assert.ok(view.noticeText.includes("REGISTRATION_INVITE_CODE"));
  assert.ok(view.noticeText.includes("localhost"));
  assert.equal(view.blockedSubmitError, BOOTSTRAP_BLOCKED_DETAIL);
});

test("configured bootstrap invite requires invite input without blocking registration", () => {
  const view = resolveAuthGatePresentation({
    required: true,
    authenticated: false,
    hasUsers: false,
    inviteRequired: true,
    bootstrapBlocked: false,
    user: null,
  });

  assert.equal(view.bootstrapBlocked, false);
  assert.equal(view.showInviteInput, true);
  assert.equal(view.registerDisabled, false);
  assert.equal(view.noticeTone, "warning");
  assert.ok(view.noticeText.includes("初始化邀请码"));
  assert.equal(view.registerSubmitLabel, "创建账号");
});

test("local loopback bootstrap allows creating first admin without invite code", () => {
  const view = resolveAuthGatePresentation({
    required: true,
    authenticated: false,
    hasUsers: false,
    inviteRequired: false,
    bootstrapBlocked: false,
    user: null,
  });

  assert.equal(view.bootstrapBlocked, false);
  assert.equal(view.showInviteInput, false);
  assert.equal(view.registerDisabled, false);
  assert.equal(view.noticeTone, "warning");
  assert.equal(view.registerSubmitLabel, "创建账号");
});

test("existing users keep normal login/register flow with invite requirement", () => {
  const view = resolveAuthGatePresentation({
    required: true,
    authenticated: false,
    hasUsers: true,
    inviteRequired: true,
    bootstrapBlocked: false,
    user: null,
  });

  assert.equal(view.hasUsers, true);
  assert.equal(view.bootstrapBlocked, false);
  assert.equal(view.showInviteInput, true);
  assert.equal(view.registerDisabled, false);
  assert.equal(view.noticeTone, "none");
});
