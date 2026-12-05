/**
 * HOME-5 — the guide films on the Workspace Home: every film is offered, and
 * picking one plays it in place.
 */
import { fireEvent, render, screen } from "@testing-library/react"

// Radix portals do not render in jsdom: render the menu inline.
jest.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({
    children,
    onSelect,
    ...rest
  }: {
    children: React.ReactNode
    onSelect?: () => void
    "data-testid"?: string
  }) => (
    <div role="menuitem" data-testid={rest["data-testid"]} onClick={() => onSelect?.()}>
      {children}
    </div>
  ),
}))

import { HomeVideosMenu } from "../HomeVideosMenu"
import { VIDEOS } from "@/pages/user/home/homeContent"

describe("HomeVideosMenu", () => {
  it("offers every Home film, the same list today's Home offers", () => {
    render(<HomeVideosMenu videos={VIDEOS} />)
    expect(screen.getByTestId("home-workspace-videos")).toHaveTextContent("Videos")
    for (const v of VIDEOS) expect(screen.getByTestId(`home-workspace-video-${v.id}`)).toHaveTextContent(v.title)
  })

  it("plays the picked film in the player", () => {
    render(<HomeVideosMenu videos={VIDEOS} />)
    const film = VIDEOS[1]
    fireEvent.click(screen.getByTestId(`home-workspace-video-${film.id}`))
    const player = document.querySelector("video")
    expect(player).not.toBeNull()
    expect(player).toHaveAttribute("src", film.src)
    expect(player).toHaveAttribute("aria-label", film.title)
  })

  it("renders nothing with no films", () => {
    const { container } = render(<HomeVideosMenu videos={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
