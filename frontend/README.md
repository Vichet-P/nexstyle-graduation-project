# NexStyle Frontend

React + Vite frontend for the NexStyle ecommerce application.

## Structure

```text
src/
  api/          HTTP clients and endpoint modules
  assets/       Static images, icons, and media used by the UI
  components/   Reusable UI, layout, and feature components
  context/      React context objects and provider components
  hooks/        Shared React hooks for consuming app state
  pages/        Route-level screens grouped by user area
  routes/       Route definitions and access guards
  utils/        Shared formatting, constants, and helper functions
```

## Conventions

- Keep route-level screens in `pages/`.
- Extract reusable UI from large pages into `components/`.
- Put backend calls in `api/`, not directly inside components.
- Put shared state providers in `context/` and consume them through `hooks/`.
- Keep feature-specific helpers near the feature component that uses them.

## Scripts

```bash
npm run dev
npm run lint
npm run build
```
