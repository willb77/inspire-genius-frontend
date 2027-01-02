import React from "react"
import { render, screen } from "@testing-library/react"

import SuperAdminOrganizations from "../OrganizationManagement"

/**
 * Organizations → Action → "PRISM survey access": shown to approvers only, and
 * it opens the organisation dialog for that row. For anyone else the item is
 * off and the dialog is not even mounted.
 */

jest.mock("@/layouts/SuperAdminLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useNavigate: () => jest.fn(),
}))

type Col = { key: string; render?: (row: unknown) => React.ReactNode }
jest.mock("@/components/super-admin/organization/DataTable", () => ({
  DataTable: ({ columns, data }: { columns: Col[]; data: unknown[] }) => (
    <div>{data.map((row, i) => <div key={i}>{columns.find((c) => c.key === "actions")?.render?.(row)}</div>)}</div>
  ),
}))

const menuProps: Record<string, unknown>[] = []
jest.mock("@/components/shared/ActionMenu", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    menuProps.push(props)
    return <div data-testid="action-menu" />
  },
}))
jest.mock("@/components/shared/Pagination", () => ({ __esModule: true, default: () => null }))
jest.mock("@/components/shared/forms/ConfirmActionModal", () => ({ __esModule: true, default: () => null }))
jest.mock("@/components/super-admin/organization/CreateOrganizationDialog", () => ({ __esModule: true, default: () => null }))
jest.mock("@/components/super-admin/ManagementHeader", () => ({ __esModule: true, default: () => null }))

const mockOrgList = {
  data: { data: { organizations: [{ id: "org-1", name: "Example College", type: "school", status: true }], total: 1 } },
  isLoading: false, isError: false, refetch: () => {},
}
jest.mock("@/hooks/super-admin/organization-management/useOrganizationManagement", () => ({
  useOrganizationManagement: () => mockOrgList,
  useDeactivateOrganization: () => ({ mutate: jest.fn(), isPending: false }),
}))

let perms = { canManagePrismAccess: false, isOwner: false }
jest.mock("@/hooks/super-admin/prism-access/usePrismAccessAdmin", () => ({
  usePrismAccessPermissions: () => perms,
}))

const dialogProps: Record<string, unknown>[] = []
jest.mock("@/components/super-admin/prism-access/OrgPrismAccessDialog", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    dialogProps.push(props)
    return <div data-testid="org-prism-dialog" data-open={String(props.open)} />
  },
}))

const lastMenu = () => menuProps[menuProps.length - 1]

describe("Organizations row menu — PRISM survey access", () => {
  beforeEach(() => {
    menuProps.length = 0
    dialogProps.length = 0
  })

  it("is off, and the dialog is not mounted, for a non-approver", () => {
    perms = { canManagePrismAccess: false, isOwner: false }
    render(<SuperAdminOrganizations />)
    expect(lastMenu().showPrismAccess).toBe(false)
    expect(screen.queryByTestId("org-prism-dialog")).not.toBeInTheDocument()
  })

  it("is on for an approver, and opens the dialog for that row only", async () => {
    perms = { canManagePrismAccess: true, isOwner: false }
    const { rerender } = render(<SuperAdminOrganizations />)
    expect(lastMenu().showPrismAccess).toBe(true)
    expect(screen.getByTestId("org-prism-dialog")).toHaveAttribute("data-open", "false")

    const { act } = await import("react")
    act(() => (lastMenu().onPrismAccess as () => void)())
    rerender(<SuperAdminOrganizations />)

    expect(screen.getByTestId("org-prism-dialog")).toHaveAttribute("data-open", "true")
    expect(dialogProps[dialogProps.length - 1].target).toEqual({ id: "org-1", name: "Example College" })
  })

  it("leaves the other row actions as they were", () => {
    perms = { canManagePrismAccess: true, isOwner: false }
    render(<SuperAdminOrganizations />)
    const p = lastMenu()
    expect(p.showView).toBe(true)
    expect(p.showActivity).toBe(true)
    expect(p.showEdit).toBe(false)
    expect(p.showResend).toBe(false)
  })
})
