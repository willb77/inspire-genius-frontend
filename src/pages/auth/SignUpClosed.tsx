import { useLayoutEffect, useState } from "react"
import { Navigate } from "react-router-dom"
import { captureInviteFromLocation } from "@/lib/practitionerInvite"

/**
 * `/signup` when self-service sign-up is off: go to the login page. An invite
 * token in the fragment is kept first, so an existing user can still claim it
 * after signing in.
 */
export default function SignUpClosed() {
  const [captured, setCaptured] = useState(false)
  useLayoutEffect(() => {
    captureInviteFromLocation()
    setCaptured(true)
  }, [])
  return captured ? <Navigate to="/login" replace /> : null
}
