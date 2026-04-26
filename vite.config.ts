import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const readRequestBody = (req: import('http').IncomingMessage) => {
  return new Promise<string>((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 30 * 1024 * 1024) {
        reject(new Error('Request body is too large.'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
};

const sendJson = (res: import('http').ServerResponse, statusCode: number, payload: unknown) => {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
};

const openAIImagePlugin = (env: Record<string, string>) => ({
  name: 'openai-image-api',
  configureServer(server: any) {
    server.middlewares.use('/api/openai-image', async (req: import('http').IncomingMessage, res: import('http').ServerResponse) => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'Method not allowed.' });
        return;
      }

      try {
        const apiKey = env.OPENAI_API_KEY;
        if (!apiKey) {
          sendJson(res, 400, { error: 'Missing OpenAI API key. Add OPENAI_API_KEY to .env.local, then restart the dev server.' });
          return;
        }

        const { prompt, imageUrls } = JSON.parse(await readRequestBody(req));
        if (!prompt || !Array.isArray(imageUrls) || imageUrls.length === 0) {
          sendJson(res, 400, { error: 'Prompt and at least one image are required.' });
          return;
        }

        const response = await fetch('https://api.openai.com/v1/responses', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: env.OPENAI_RESPONSES_MODEL || 'gpt-5',
            input: [
              {
                role: 'user',
                content: [
                  { type: 'input_text', text: prompt },
                  ...imageUrls.map((imageUrl: string) => ({ type: 'input_image', image_url: imageUrl })),
                ],
              },
            ],
            tools: [
              {
                type: 'image_generation',
              },
            ],
          }),
        });

        const result = await response.json();
        if (!response.ok) {
          sendJson(res, response.status, { error: result?.error?.message || 'OpenAI image generation failed.' });
          return;
        }

        const imageOutput = result.output?.find((item: any) => item.type === 'image_generation_call' && item.result);
        if (!imageOutput?.result) {
          sendJson(res, 502, { error: 'OpenAI did not return an image.' });
          return;
        }

        sendJson(res, 200, { imageUrl: `data:image/png;base64,${imageOutput.result}` });
      } catch (error: any) {
        sendJson(res, 500, { error: error?.message || 'OpenAI image generation failed.' });
      }
    });
  },
});

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react(), openAIImagePlugin(env)],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
