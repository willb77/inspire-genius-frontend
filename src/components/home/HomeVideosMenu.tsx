/**
 * HOME-5 — the guide films on the Workspace Home.
 *
 * Today's Home reaches these only through the Welcome tile's "Videos"
 * dropdown, and the Workspace layout has no Welcome tile, so without this the
 * seven studio tours would have no path at all. Same list (`homeContent.ts`),
 * same titles, same in-page player.
 */
import { useState, type JSX } from "react"
import { useTranslation } from "react-i18next"
import { ChevronDown, Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { DashboardVideo } from "@/components/dashboard/v2/WatchVideoCard"

export interface HomeVideosMenuProps {
  videos: DashboardVideo[]
}

export function HomeVideosMenu({ videos }: HomeVideosMenuProps): JSX.Element | null {
  const { t } = useTranslation("dashboard")
  const [playing, setPlaying] = useState<DashboardVideo | null>(null)
  if (videos.length === 0) return null

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" data-testid="home-workspace-videos">
            <Play className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t("homeV2.videos", { defaultValue: "Videos" })}
            <ChevronDown className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          {videos.map((video) => (
            <DropdownMenuItem
              key={video.id}
              data-testid={`home-workspace-video-${video.id}`}
              onSelect={() => setPlaying(video)}
            >
              <Play className="mr-2 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{video.title}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={playing !== null}
        onOpenChange={(open) => {
          if (!open) setPlaying(null)
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{playing?.title}</DialogTitle>
          </DialogHeader>
          {playing ? (
            <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
              <video
                key={playing.id}
                src={playing.src}
                controls
                autoPlay
                preload="metadata"
                playsInline
                className="h-full w-full bg-black object-contain"
                aria-label={playing.title}
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}

export default HomeVideosMenu
