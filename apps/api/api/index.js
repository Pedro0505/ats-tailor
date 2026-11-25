// Vercel serverless entry point. vercel.json rewrites every path to this function; the Nest
// app (compiled to dist/ by `npm run build:vercel`) is created once per instance and reused.
import { createApp } from '../dist/app.setup.js';

let handlerPromise;

function getHandler() {
  handlerPromise ??= createApp().then(async (app) => {
    await app.init();
    return app.getHttpAdapter().getInstance();
  });
  return handlerPromise;
}

export default async function handler(req, res) {
  const express = await getHandler();
  return express(req, res);
}
