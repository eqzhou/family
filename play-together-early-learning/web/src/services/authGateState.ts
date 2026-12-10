import type { AuthStatusDTO } from "../types/api";

export interface AuthGatePresentation {
  hasUsers: boolean;
  inviteRequired: boolean;
  bootstrapBlocked: boolean;
  showInviteInput: boolean;
  registerDisabled: boolean;
  subtitle: string;
  noticeTone: "none" | "warning" | "blocked";
  noticeText: string;
  registerSubmitLabel: string;
  blockedSubmitError: string;
}

export const BOOTSTRAP_BLOCKED_DETAIL =
  "请先在 .env 配置 REGISTRATION_INVITE_CODE，或于本机访问完成初始化";

export function resolveAuthGatePresentation(
  authStatus: AuthStatusDTO | null,
): AuthGatePresentation {
  const hasUsers = authStatus ? authStatus.hasUsers : true;
  const inviteRequired = authStatus ? authStatus.inviteRequired : false;
  const bootstrapBlocked = !hasUsers && Boolean(authStatus?.bootstrapBlocked);

  if (hasUsers) {
    return {
      hasUsers: true,
      inviteRequired,
      bootstrapBlocked: false,
      showInviteInput: inviteRequired,
      registerDisabled: false,
      subtitle: "登录账号进入，不同账号数据相互隔离",
      noticeTone: "none",
      noticeText: "",
      registerSubmitLabel: "创建账号",
      blockedSubmitError: BOOTSTRAP_BLOCKED_DETAIL,
    };
  }

  if (bootstrapBlocked) {
    return {
      hasUsers: false,
      inviteRequired: true,
      bootstrapBlocked: true,
      showInviteInput: false,
      registerDisabled: true,
      subtitle: "当前为非本机访问且未配置初始化邀请码，无法直接创建首个管理员",
      noticeTone: "blocked",
      noticeText:
        "公网/远程初始化已拦截：请先在服务器 .env 配置 REGISTRATION_INVITE_CODE 并重启服务，或在本机（localhost / 127.0.0.1）访问完成首个管理员创建。",
      registerSubmitLabel: "需先配置初始化邀请码或本机访问",
      blockedSubmitError: BOOTSTRAP_BLOCKED_DETAIL,
    };
  }

  return {
    hasUsers: false,
    inviteRequired,
    bootstrapBlocked: false,
    showInviteInput: inviteRequired,
    registerDisabled: false,
    subtitle: "系统尚未创建任何账号，注册后将成为首个管理员",
    noticeTone: "warning",
    noticeText: inviteRequired
      ? "创建首个管理员账号：请输入管理员配置的初始化邀请码，注册后系统将把存量数据认领给该管理员。"
      : "创建首个管理员账号：注册后系统将把存量数据认领给该管理员。",
    registerSubmitLabel: "创建账号",
    blockedSubmitError: BOOTSTRAP_BLOCKED_DETAIL,
  };
}
