import { useEffect, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Building2, ImagePlus, Mail, UserPlus, Users, X } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { api, type OrganizationRole } from "@/lib/api"
import { authClient, useSession } from "@/lib/auth-client"
import {
  getOrganizationMetadataText,
  parseOrganizationMetadata,
} from "@/lib/organization"
import { cn } from "@/lib/utils"

const roleLabels: Record<string, string> = {
  owner: "所有者",
  admin: "主任",
  member: "研究人员",
}

function roleLabel(role: string | null | undefined) {
  if (!role) return "研究人员"
  return role
    .split(",")
    .map((part) => roleLabels[part.trim()] ?? part.trim())
    .join("、")
}

function hasRole(value: string | null | undefined, role: OrganizationRole) {
  return Boolean(
    value
      ?.split(",")
      .map((part) => part.trim())
      .includes(role),
  )
}

function primaryRole(value: string): OrganizationRole {
  if (hasRole(value, "owner")) return "owner"
  if (hasRole(value, "admin")) return "admin"
  return "member"
}

type OrganizationSettingsData = {
  id: string
  name: string
  slug: string
  logo?: string | null
  metadata?: unknown
}

function OrganizationSettingsCard({
  organization,
  canEdit,
  onSaved,
  notify,
}: {
  organization: OrganizationSettingsData
  canEdit: boolean
  onSaved: () => Promise<void>
  notify: (kind: "ok" | "error", text: string) => void
}) {
  const initialMetadata = parseOrganizationMetadata(organization.metadata)
  const [name, setName] = useState(organization.name)
  const [englishName, setEnglishName] = useState(
    getOrganizationMetadataText(initialMetadata, "englishName"),
  )
  const [logo, setLogo] = useState(organization.logo ?? "")
  const [logoError, setLogoError] = useState<string | null>(null)

  const updateOrganization = useMutation({
    mutationFn: async () => {
      const normalizedName = name.trim()
      if (!normalizedName) throw new Error("请输入组织名称")

      const { error } = await authClient.organization.update({
        organizationId: organization.id,
        data: {
          name: normalizedName,
          logo: logo.trim() || null,
          metadata: {
            ...initialMetadata,
            englishName: englishName.trim(),
          },
        },
      })
      if (error) throw new Error(error.message ?? "保存组织设置失败")
    },
    onSuccess: async () => {
      notify("ok", "组织设置已保存")
      await onSaved()
    },
    onError: (error: Error) => notify("error", error.message),
  })

  const handleLogoFile = (file: File | undefined) => {
    setLogoError(null)
    if (!file) return
    if (!file.type.startsWith("image/")) {
      setLogoError("请选择图片文件")
      return
    }
    if (file.size > 500 * 1024) {
      setLogoError("Logo 图片不能超过 500 KB")
      return
    }

    const reader = new FileReader()
    reader.onload = () => setLogo(typeof reader.result === "string" ? reader.result : "")
    reader.onerror = () => setLogoError("读取图片失败，请重试")
    reader.readAsDataURL(file)
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Building2 className="h-4 w-4 text-primary" />
          组织设置
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            updateOrganization.mutate()
          }}
        >
          <div className="flex items-center gap-4 rounded-lg bg-slate-50 p-3">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
              {logo ? (
                <img src={logo} alt={`${name || "组织"} Logo`} className="h-full w-full object-cover" />
              ) : (
                <Building2 className="h-8 w-8 text-slate-300" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-slate-700">组织 Logo</div>
              <div className="mt-1 text-xs text-slate-400">建议使用正方形图片，不超过 500 KB</div>
              {canEdit && (
                <>
                  <input
                    id="organization-logo-file"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => handleLogoFile(event.target.files?.[0])}
                  />
                  <label
                    htmlFor="organization-logo-file"
                    className="mt-2 inline-flex h-8 cursor-pointer items-center rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    <ImagePlus className="mr-1.5 h-3.5 w-3.5" />
                    上传图片
                  </label>
                </>
              )}
            </div>
          </div>

          {logoError && (
            <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">{logoError}</div>
          )}

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600" htmlFor="organization-name">
              组织名称
            </label>
            <Input
              id="organization-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={!canEdit}
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              className="text-sm font-medium text-slate-600"
              htmlFor="organization-english-name"
            >
              英文名称
            </label>
            <Input
              id="organization-english-name"
              value={englishName}
              onChange={(event) => setEnglishName(event.target.value)}
              placeholder="English organization name"
              disabled={!canEdit}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600" htmlFor="organization-slug">
              组织标识
            </label>
            <Input id="organization-slug" value={organization.slug} disabled />
            <div className="text-xs text-slate-400">系统内部标识，不支持在此修改</div>
          </div>

          {updateOrganization.isError && (
            <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">
              {(updateOrganization.error as Error).message}
            </div>
          )}

          {canEdit ? (
            <Button type="submit" disabled={updateOrganization.isPending}>
              {updateOrganization.isPending ? "保存中…" : "保存设置"}
            </Button>
          ) : (
            <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-500">
              当前角色仅可查看组织设置。
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}

export function OrganizationsPage() {
  const queryClient = useQueryClient()
  const { data: session } = useSession()
  const { data: activeOrganization, refetch: refetchActiveOrganization } =
    authClient.useActiveOrganization()

  const [memberName, setMemberName] = useState("")
  const [memberEmail, setMemberEmail] = useState("")
  const [memberPassword, setMemberPassword] = useState("")
  const [memberRole, setMemberRole] = useState<OrganizationRole>("member")
  const [memberDialogOpen, setMemberDialogOpen] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null)

  const currentMember = activeOrganization?.members?.find(
    (member) => member.userId === session?.user.id,
  )
  const currentUserIsOwner = hasRole(currentMember?.role, "owner")
  const canManageMembers =
    currentUserIsOwner || hasRole(currentMember?.role, "admin")

  const notify = (kind: "ok" | "error", text: string) => {
    setFeedback({ kind, text })
    window.setTimeout(() => setFeedback(null), 4000)
  }

  const refreshAll = async () => {
    await Promise.all([
      refetchActiveOrganization(),
      queryClient.invalidateQueries({ queryKey: ["org-invitations"] }),
      queryClient.invalidateQueries({ queryKey: ["my-invitations"] }),
    ])
  }

  const myInvitations = useQuery({
    queryKey: ["my-invitations"],
    queryFn: async () => {
      const { data, error } = await authClient.organization.listUserInvitations()
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })

  const orgInvitations = useQuery({
    queryKey: ["org-invitations", activeOrganization?.id],
    enabled: Boolean(activeOrganization?.id && canManageMembers),
    queryFn: async () => {
      const { data, error } = await authClient.organization.listInvitations({
        query: { organizationId: activeOrganization!.id },
      })
      if (error) throw new Error(error.message)
      return (data ?? []).filter((invitation) => invitation.status === "pending")
    },
  })

  const createMember = useMutation({
    mutationFn: async () => {
      if (!activeOrganization) throw new Error("请先选择组织")
      const name = memberName.trim()
      const email = memberEmail.trim()
      if (!name) throw new Error("请输入成员姓名")
      if (!email) throw new Error("请输入成员邮箱")
      if (memberPassword.length < 8) throw new Error("初始密码至少需要 8 位")
      await api.createOrganizationMember(activeOrganization.id, {
        name,
        email,
        password: memberPassword,
        role: memberRole,
      })
    },
    onSuccess: async () => {
      setMemberName("")
      setMemberEmail("")
      setMemberPassword("")
      setMemberRole("member")
      setMemberDialogOpen(false)
      notify("ok", "成员已添加，可使用初始密码登录")
      await refreshAll()
    },
    onError: (error: Error) => notify("error", error.message),
  })

  useEffect(() => {
    if (!memberDialogOpen) return

    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !createMember.isPending) {
        setMemberDialogOpen(false)
      }
    }

    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [memberDialogOpen, createMember.isPending])

  const updateMemberRole = useMutation({
    mutationFn: async ({
      memberId,
      role,
    }: {
      memberId: string
      role: OrganizationRole
    }) => {
      if (!activeOrganization) throw new Error("请先选择组织")
      const { error } = await authClient.organization.updateMemberRole({
        memberId,
        role,
        organizationId: activeOrganization.id,
      })
      if (error) throw new Error(error.message ?? "更新角色失败")
    },
    onSuccess: async () => {
      notify("ok", "成员角色已更新")
      await refreshAll()
    },
    onError: (error: Error) => notify("error", error.message),
  })

  const cancelInvitation = useMutation({
    mutationFn: async (invitationId: string) => {
      const { error } = await authClient.organization.cancelInvitation({ invitationId })
      if (error) throw new Error(error.message ?? "取消邀请失败")
    },
    onSuccess: refreshAll,
    onError: (error: Error) => notify("error", error.message),
  })

  const acceptInvitation = useMutation({
    mutationFn: async (invitationId: string) => {
      const { data, error } = await authClient.organization.acceptInvitation({ invitationId })
      if (error) throw new Error(error.message ?? "接受邀请失败")
      return data
    },
    onSuccess: async (data) => {
      notify("ok", "已加入组织")
      if (data?.invitation.organizationId) {
        await authClient.organization.setActive({ organizationId: data.invitation.organizationId })
      }
      await refreshAll()
    },
    onError: (error: Error) => notify("error", error.message),
  })

  const rejectInvitation = useMutation({
    mutationFn: async (invitationId: string) => {
      const { error } = await authClient.organization.rejectInvitation({ invitationId })
      if (error) throw new Error(error.message ?? "拒绝邀请失败")
    },
    onSuccess: refreshAll,
    onError: (error: Error) => notify("error", error.message),
  })

  const removeMember = useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await authClient.organization.removeMember({
        memberIdOrEmail: memberId,
      })
      if (error) throw new Error(error.message ?? "移除成员失败")
    },
    onSuccess: refreshAll,
    onError: (error: Error) => notify("error", error.message),
  })

  const pendingMyInvitations = (myInvitations.data ?? []).filter(
    (invitation) => invitation.status === "pending",
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-800">组织管理</h1>
        {feedback && (
          <div
            className={cn(
              "rounded-md px-3 py-1.5 text-sm",
              feedback.kind === "ok" ? "bg-teal-50 text-teal-700" : "bg-red-50 text-red-600",
            )}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {memberDialogOpen && activeOrganization && canManageMembers && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4 py-8 backdrop-blur-[1px]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !createMember.isPending) {
              setMemberDialogOpen(false)
            }
          }}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-member-title"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <div>
                <h2 id="add-member-title" className="text-lg font-semibold text-slate-800">
                  添加人员
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  添加到 {activeOrganization.name}，账号创建后可立即登录。
                </p>
              </div>
              <button
                type="button"
                className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                aria-label="关闭"
                onClick={() => setMemberDialogOpen(false)}
                disabled={createMember.isPending}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              className="flex flex-col gap-4 px-6 py-5"
              onSubmit={(event) => {
                event.preventDefault()
                createMember.mutate()
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-600" htmlFor="member-name">
                    姓名
                  </label>
                  <Input
                    id="member-name"
                    value={memberName}
                    onChange={(event) => setMemberName(event.target.value)}
                    placeholder="请输入成员姓名"
                    autoComplete="off"
                    autoFocus
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-600">角色</label>
                  <Select
                    value={memberRole}
                    onValueChange={(value) => setMemberRole(value as OrganizationRole)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="member">研究人员</SelectItem>
                      <SelectItem value="admin">主任</SelectItem>
                      {currentUserIsOwner && <SelectItem value="owner">所有者</SelectItem>}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-600" htmlFor="member-email">
                  登录邮箱
                </label>
                <Input
                  id="member-email"
                  type="email"
                  value={memberEmail}
                  onChange={(event) => setMemberEmail(event.target.value)}
                  placeholder="name@example.com"
                  autoComplete="off"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-600" htmlFor="member-password">
                  初始密码
                </label>
                <Input
                  id="member-password"
                  type="password"
                  value={memberPassword}
                  onChange={(event) => setMemberPassword(event.target.value)}
                  placeholder="请输入 8–128 位初始密码"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                />
                <p className="text-xs text-slate-400">
                  请通过安全方式告知成员，已有邮箱账号不会被覆盖。
                </p>
              </div>

              {createMember.isError && (
                <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">
                  {(createMember.error as Error).message}
                </div>
              )}

              <div className="mt-1 flex justify-end gap-2 border-t border-slate-100 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setMemberDialogOpen(false)}
                  disabled={createMember.isPending}
                >
                  取消
                </Button>
                <Button type="submit" disabled={createMember.isPending}>
                  {createMember.isPending ? "添加中…" : "添加人员"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pendingMyInvitations.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/60">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Mail className="h-4 w-4 text-amber-600" />
              我收到的邀请
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {pendingMyInvitations.map((invitation) => (
              <div
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white px-3 py-2"
              >
                <div className="text-sm text-slate-700">
                  邀请你以
                  <Badge variant="gray" className="mx-1">
                    {roleLabel(invitation.role)}
                  </Badge>
                  身份加入组织
                  <span className="ml-1 font-medium">
                    {(invitation as { organizationName?: string }).organizationName ??
                      invitation.organizationId}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => acceptInvitation.mutate(invitation.id)}
                    disabled={acceptInvitation.isPending}
                  >
                    接受
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => rejectInvitation.mutate(invitation.id)}
                    disabled={rejectInvitation.isPending}
                  >
                    拒绝
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-[400px_1fr]">
        <div>
          {activeOrganization ? (
            <OrganizationSettingsCard
              organization={activeOrganization}
              canEdit={canManageMembers}
              onSaved={refreshAll}
              notify={notify}
            />
          ) : (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Building2 className="h-4 w-4 text-primary" />
                  组织设置
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="rounded-md bg-slate-50 px-3 py-6 text-center text-sm text-slate-500">
                  尚未配置组织，请联系系统管理员
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-primary" />
              {activeOrganization ? `${activeOrganization.name} · 成员` : "组织成员"}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {!activeOrganization && (
              <div className="rounded-md bg-slate-50 px-3 py-8 text-center text-sm text-slate-500">
                尚未配置组织，暂时无法管理人员
              </div>
            )}

            {activeOrganization && (
              <>
                {canManageMembers ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-100 bg-teal-50/40 px-4 py-3">
                    <div>
                      <div className="text-sm font-medium text-slate-700">人员与角色管理</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        创建登录账号、设置初始密码并分配组织角色。
                      </div>
                    </div>
                    <Button
                      type="button"
                      onClick={() => {
                        createMember.reset()
                        setMemberDialogOpen(true)
                      }}
                    >
                      <UserPlus className="mr-2 h-4 w-4" />
                      添加人员
                    </Button>
                  </div>
                ) : (
                  <div className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-500">
                    你当前是研究人员，只有所有者或主任可以管理成员。
                  </div>
                )}

                <div className="overflow-hidden rounded-md border border-slate-200">
                  {(activeOrganization.members ?? []).map((member) => {
                    const isSelf = member.userId === session?.user.id
                    const memberIsOwner = hasRole(member.role, "owner")
                    const canEditThisMember =
                      canManageMembers &&
                      !isSelf &&
                      (currentUserIsOwner || !memberIsOwner)
                    return (
                      <div
                        key={member.id}
                        className="flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5 last:border-b-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-primary">
                            {(member.user.name || member.user.email).slice(0, 1)}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-slate-700">
                              {member.user.name || member.user.email}
                              {isSelf && <span className="ml-1 text-xs text-slate-400">（我）</span>}
                            </div>
                            <div className="truncate text-xs text-slate-400">{member.user.email}</div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {canEditThisMember ? (
                            <Select
                              value={primaryRole(member.role)}
                              onValueChange={(value) =>
                                updateMemberRole.mutate({
                                  memberId: member.id,
                                  role: value as OrganizationRole,
                                })
                              }
                              disabled={updateMemberRole.isPending}
                            >
                              <SelectTrigger className="h-8 w-[112px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="member">研究人员</SelectItem>
                                <SelectItem value="admin">主任</SelectItem>
                                {currentUserIsOwner && (
                                  <SelectItem value="owner">所有者</SelectItem>
                                )}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge variant={memberIsOwner ? "default" : "gray"}>
                              {roleLabel(member.role)}
                            </Badge>
                          )}
                          {canManageMembers && !memberIsOwner && !isSelf && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => removeMember.mutate(member.id)}
                              disabled={removeMember.isPending}
                            >
                              移除
                            </Button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {(orgInvitations.data ?? []).length > 0 && (
                  <div>
                    <div className="mb-2 text-sm font-medium text-slate-600">待处理的邀请</div>
                    <div className="flex flex-col gap-2">
                      {(orgInvitations.data ?? []).map((invitation) => (
                        <div
                          key={invitation.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-2"
                        >
                          <div className="text-sm text-slate-600">
                            {invitation.email}
                            <Badge variant="gray" className="ml-2">
                              {roleLabel(invitation.role)}
                            </Badge>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => cancelInvitation.mutate(invitation.id)}
                            disabled={cancelInvitation.isPending}
                          >
                            取消邀请
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
