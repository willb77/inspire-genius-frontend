import { agentApi } from "@/lib/agentApi"
import type { VerticalApiResponse } from "@/verticals/core"
import type {
  CostQuery,
  DegreePlan,
  DegreePlanInputsBody,
  DiscoveryAlignment,
  DiscoveryCareers,
  DiscoveryCost,
  DiscoveryEducation,
  DiscoveryGoals,
  DiscoveryJob,
  DiscoveryJourney,
  DiscoveryPays,
  DiscoveryPlan,
  DiscoveryProgramSchools,
  DiscoveryPrograms,
  DiscoverySchools,
  DiscoveryStatus,
  ProgramChoice,
  SavedDegreePlanInputs,
  SavedProgramChoice,
  SchoolsQuery,
} from "@/types/career-discovery"
import type { SelfPortrait } from "@/types/lumen"

// Discovery's routes live on the Agent Engine at /v1/agents/career-discovery —
// the only prefix API Gateway routes there — so they go through `agentApi`.
const PREFIX = "/v1/agents/career-discovery"

async function get<T>(path: string) {
  const { data } = await agentApi.get<VerticalApiResponse<T>>(`${PREFIX}${path}`)
  return data
}

export const getDiscoveryStatus = () => get<DiscoveryStatus>("/status")
export const getDiscoveryJourney = () => get<DiscoveryJourney>("/journey")
export const getDiscoveryPortrait = () => get<SelfPortrait>("/portrait")
export const getDiscoveryCareers = () => get<DiscoveryCareers>("/careers")
export const getDiscoveryPays = () => get<DiscoveryPays>("/salaries")

/** F3: the same areas, each with its pay in one state. The state is used for the lookup and never stored. */
export async function getDiscoveryLocalPays(state: string) {
  const { data } = await agentApi.get<VerticalApiResponse<DiscoveryPays>>(`${PREFIX}/salaries`, {
    params: { state },
  })
  return data
}
export const getDiscoveryGoals = () => get<DiscoveryGoals>("/goals")
export const getDiscoveryAlignment = () => get<DiscoveryAlignment>("/alignment")
export const getDiscoveryAlignmentJob = (jobId: string) =>
  get<DiscoveryJob>(`/alignment/jobs/${encodeURIComponent(jobId)}`)
export const getDiscoveryPlan = () => get<DiscoveryPlan>("/plan")
export const getDiscoveryEducation = () => get<DiscoveryEducation>("/education")

/** Schools offering one path's field at one level in one state. The state is not stored. */
export async function getDiscoverySchools(q: SchoolsQuery) {
  const { data } = await agentApi.get<VerticalApiResponse<DiscoverySchools>>(
    `${PREFIX}/education/schools`,
    { params: { cip: q.cip, level: q.level, state: q.state } }
  )
  return data
}

/** DISC-3: Cost and payback for one school's program. No income is sent: none is asked for. */
export async function getDiscoveryCost(q: CostQuery) {
  const { data } = await agentApi.get<VerticalApiResponse<DiscoveryCost>>(`${PREFIX}/cost`, {
    params: { cip: q.cip, level: q.level, school: q.school },
  })
  return data
}

/** DISC-4: schools that have published their catalog here. */
export const getProgramSchools = () => get<DiscoveryProgramSchools>("/education/programs/schools")

/** DISC-4: one school's programs, ranked by the server. No school: the saved or suggested one. */
export async function getProgramSuggestions(school: string | null) {
  const { data } = await agentApi.get<VerticalApiResponse<DiscoveryPrograms>>(
    `${PREFIX}/education/programs`,
    { params: school ? { school } : {} }
  )
  return data
}

/** DISC-4: save the chosen school (and program). The server keeps ids only. */
export async function saveProgramChoice(body: ProgramChoice) {
  const { data } = await agentApi.put<VerticalApiResponse<SavedProgramChoice>>(
    `${PREFIX}/education/programs/choice`,
    body
  )
  return data
}

/** DISC-5: the degree plan for the chosen program(s), built by the server. Reading writes nothing. */
export const getDegreePlan = () => get<DegreePlan>("/education/degree-plan")

/** DISC-5: completed courses (self-reported) and the plan's settings. The server keeps ids only. */
export async function saveDegreePlanInputs(body: DegreePlanInputsBody) {
  const { data } = await agentApi.put<VerticalApiResponse<SavedDegreePlanInputs>>(
    `${PREFIX}/education/degree-plan/inputs`,
    body
  )
  return data
}

/** The birth year is sent once; the server keeps only an age band. */
export async function recordDiscoveryAge(birthYear: number) {
  const { data } = await agentApi.post<VerticalApiResponse<DiscoveryJourney>>(
    `${PREFIX}/journey/age`,
    { birthYear }
  )
  return data
}

export async function saveDiscoveryAbout(body: { schoolLevel: string | null; interests: string[] }) {
  const { data } = await agentApi.put<VerticalApiResponse<DiscoveryJourney>>(
    `${PREFIX}/journey/about`,
    body
  )
  return data
}

export async function advanceDiscovery(body: { stageId: string; state?: string }) {
  const { data } = await agentApi.post<VerticalApiResponse<DiscoveryJourney>>(
    `${PREFIX}/journey/advance`,
    body
  )
  return data
}

export async function startDiscoveryAlignment() {
  const { data } = await agentApi.post<VerticalApiResponse<DiscoveryJob>>(
    `${PREFIX}/alignment/jobs`
  )
  return data
}
