/// <reference types="vite/client" />
import type { WishperApi } from '../../shared/api'

declare global {
  interface Window {
    wishper: WishperApi
  }
}

export {}
