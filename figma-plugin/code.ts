import { buildStakeholderPage, buildSynthesisPage } from './lib/build-page'
import type { FigmaFeed } from './types'

figma.showUI(__html__, { width: 360, height: 320 })

figma.ui.onmessage = async (msg: { type: string; feed?: FigmaFeed }) => {
  if (msg.type === 'build' && msg.feed) {
    try {
      const feed = msg.feed
      if (!feed.layouts?.length) { figma.notify('No concepts in this session yet.'); return }
      for (const layout of feed.layouts) await buildStakeholderPage(layout)
      if (feed.synthesis) await buildSynthesisPage(feed.synthesis)
      figma.notify(`Built ${feed.layouts.length} page(s)${feed.synthesis ? ' + synthesis' : ''}.`)
    } catch (e) {
      figma.notify(`Build failed: ${(e as Error).message}`)
    }
  }
  if (msg.type === 'close') figma.closePlugin()
}
