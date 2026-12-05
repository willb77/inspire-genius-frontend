/**
 * HOME-5 — the additive exports from navigation.ts leave the user menu exactly
 * as it was.
 *
 * `chatNavItem`, `MY_DEVELOPMENT_ITEM` and `DOCUMENT_LIBRARY_ITEM` were hoisted
 * out of `getUserNavItems`, and `GOALS_STUDIO_ITEM` was exported, so the Home
 * Studio pills and the Meridian tile's "Open full chat" read the menu's own
 * definitions. The menu itself must not move: the expectation below is spelled
 * out literally — routes, labels, icons and route state — rather than built
 * from the exports, so a change to an export cannot also change what this test
 * expects.
 */
import {
  Bot,
  FileText,
  Flag,
  HeartPulse,
  HelpCircle,
  Home,
  MessagesSquare,
  ScrollText,
  Settings,
  Sparkles,
} from "lucide-react"
import {
  chatNavItem,
  DOCUMENT_LIBRARY_ITEM,
  getUserNavItems,
  GOALS_STUDIO_ITEM,
  MY_DEVELOPMENT_ITEM,
} from "@/constants/navigation"

const TAIL = [
  { to: "/my/goals", icon: Flag, label: "Goals Studio" },
  { to: "/interview-practice", icon: MessagesSquare, label: "Role Play" },
  { to: "/my/development", icon: HeartPulse, label: "My development" },
  { to: "/my/resume", icon: ScrollText, label: "Résumé Writer" },
  { to: "/documents", icon: FileText, label: "Document Library" },
  { to: "/settings", icon: Settings, label: "Settings" },
  { to: "/help", icon: HelpCircle, label: "Help & Support" },
]

describe("getUserNavItems — output unchanged by the HOME-5 exports", () => {
  it("Agent Engine on: Meridian chat row with autoLoadPrism, then the fixed rows", () => {
    expect(getUserNavItems(true)).toEqual([
      { to: "/home", icon: Home, label: "Home" },
      { to: "/meridian/chat", icon: Sparkles, label: "Chat with Meridian", state: { autoLoadPrism: true } },
      ...TAIL,
    ])
  })

  it("Agent Engine off: the coaches fallback, and nothing else moves", () => {
    expect(getUserNavItems(false)).toEqual([
      { to: "/home", icon: Home, label: "Home" },
      { to: "/dashboard", icon: Bot, label: "Chat with Coaches" },
      ...TAIL,
    ])
  })
})

describe("the exports are the menu's own rows", () => {
  it("chatNavItem is the chat row for both toggle states", () => {
    expect(chatNavItem(true)).toEqual(getUserNavItems(true)[1])
    expect(chatNavItem(false)).toEqual(getUserNavItems(false)[1])
    // The state is what makes MeridianChat auto-attach the PRISM CSV.
    expect(chatNavItem(true).state).toEqual({ autoLoadPrism: true })
    expect(chatNavItem(false).state).toBeUndefined()
  })

  it("My development and Document Library are the same objects the menu lists", () => {
    const menu = getUserNavItems(true)
    expect(menu).toContain(MY_DEVELOPMENT_ITEM)
    expect(menu).toContain(DOCUMENT_LIBRARY_ITEM)
  })

  it("GOALS_STUDIO_ITEM matches the menu's Goals Studio row", () => {
    expect(getUserNavItems(true).find((i) => i.label === "Goals Studio")).toEqual(GOALS_STUDIO_ITEM)
  })
})
