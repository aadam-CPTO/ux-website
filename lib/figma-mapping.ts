import type { Concept, DiffItem, FigmaFeed, LayoutSpec, SessionStatus, SynthesisSpec } from '@/types'

export function conceptToLayoutSpec(
  respondentId: string,
  stakeholder: { name: string; role: string; layer: string },
  concept: Concept
): LayoutSpec {
  return {
    version: 1,
    respondentId,
    stakeholder,
    page: {
      hero: { ...concept.hero },
      sections: [...concept.scrollStructure].sort((a, b) => a.order - b.order),
      palette: concept.visualSystem.palette,
      typography: concept.visualSystem.typography,
      conversion: concept.conversionLogic,
      openTensions: concept.openTensions,
    },
  }
}

export function buildFigmaFeed(input: {
  session: { id: string; projectName: string; status: SessionStatus }
  respondents: { id: string; name: string; role: string; layer: string; concept: Concept | null }[]
  diffItems: DiffItem[] | null
}): FigmaFeed {
  const layouts = input.respondents
    .filter(r => r.concept)
    .map(r => conceptToLayoutSpec(r.id, { name: r.name, role: r.role, layer: r.layer }, r.concept!))

  const synthesis: SynthesisSpec | null =
    input.diffItems && input.diffItems.length > 0
      ? { version: 1, sessionId: input.session.id, projectName: input.session.projectName, items: input.diffItems }
      : null

  return { session: input.session, layouts, synthesis }
}
