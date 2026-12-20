export { simulate, type PressContext, type PressHandler } from './simulator/index.mjs'

export interface PluginAction {
  id: string
  name: string
}

export interface PluginManifest {
  schemaVersion: 2
  id: string
  name: string
  version: string
  entry: 'index.js'
  permissions: []
  actions: [PluginAction, ...PluginAction[]]
}

export function validateManifest(value: unknown): asserts value is PluginManifest
