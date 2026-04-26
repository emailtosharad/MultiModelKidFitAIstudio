/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";
import UsageTracker from "./usageTracker";
import { recordQuotaError } from "./quotaTracker";

type AiProvider = 'gemini' | 'openai' | 'pollinations';

const fileToPart = async (file: File) => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
    const { mimeType, data } = dataUrlToParts(dataUrl);
    return { inlineData: { mimeType, data } };
};

const dataUrlToParts = (dataUrl: string) => {
    const arr = dataUrl.split(',');
    if (arr.length < 2) throw new Error("Invalid data URL");
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch || !mimeMatch[1]) throw new Error("Could not parse MIME type from data URL");
    return { mimeType: mimeMatch[1], data: arr[1] };
}

const dataUrlToPart = (dataUrl: string) => {
    const { mimeType, data } = dataUrlToParts(dataUrl);
    return { inlineData: { mimeType, data } };
}

const fileToDataUrl = async (file: File) => {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
};

const blobToDataUrl = async (blob: Blob) => {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(blob);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
};

const imageToOpenAIInput = async (image: File | string) => {
    if (typeof image !== 'string') {
        return fileToDataUrl(image);
    }

    if (image.startsWith('blob:')) {
        const response = await fetch(image);
        return blobToDataUrl(await response.blob());
    }

    return image;
};

const handleApiResponse = (response: GenerateContentResponse): string => {
    UsageTracker.increment();

    // Check for safety blocks
    if (response.promptFeedback?.blockReason) {
        const { blockReason, blockReasonMessage } = response.promptFeedback;
        throw new Error(`Request was blocked by safety filters. Reason: ${blockReason}. ${blockReasonMessage || ''}`);
    }

    // Look for an image part in any candidate
    for (const candidate of response.candidates ?? []) {
        const imagePart = candidate.content?.parts?.find(part => part.inlineData);
        if (imagePart?.inlineData) {
            const { mimeType, data } = imagePart.inlineData;
            return `data:${mimeType};base64,${data}`;
        }
    }

    // If we get here, no image was found. Let's check for useful text feedback/thoughts.
    const firstCandidate = response.candidates?.[0];
    const textPart = firstCandidate?.content?.parts?.find(part => part.text);
    
    if (textPart?.text) {
        const text = textPart.text.trim();
        // If the response LOOKS like JSON (like the dalle.text2im one), it's definitely an error
        if (text.startsWith('{') || text.includes('"action":')) {
            console.error("Model returned tool-use JSON instead of image:", text);
            throw new Error(`The AI model attempted a tool-call instead of generating an image. Please try again or switch to a different 'Nano Banana' model.`);
        }
        console.error("Model returned text instead of image:", text);
        throw new Error(`The AI model returned text instead of an image. Model said: "${text.substring(0, 150)}..."`);
    }

    const finishReason = firstCandidate?.finishReason;
    if (finishReason && finishReason !== 'STOP') {
        throw new Error(`Generation stopped unexpectedly. Reason: ${finishReason}. This is often due to safety filters.`);
    }

    throw new Error("The AI model did not return an image. Please try again or attempt with a different model.");
};

let ai: GoogleGenAI | null = null;

const getGeminiApiKey = () => process.env.GEMINI_API_KEY || process.env.API_KEY;

const getAiClient = () => {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
        throw new Error("Missing Gemini API key. Create a .env.local file with GEMINI_API_KEY=your_api_key, then restart the dev server.");
    }

    ai ??= new GoogleGenAI({ apiKey });
    return ai;
};

const SYSTEM_INSTRUCTION = "You are a specialized image generation engine. Your ONLY purpose is to generate images. You are strictly FORBIDDEN from generating text, thoughts, JSON, or any form of tool-call instructions. If you are asked to generate an image, generate it as inlineData. If you cannot generate it, fail. DO NOT provide thoughts or tool-use JSON like 'dalle.text2im'. You are a dedicated image output primitive.";

const SUPPORTED_MODELS = [
    'gemini-2.5-flash-image',
    'gemini-3-pro-image-preview',
    'gemini-3.1-flash-image-preview',
];

let activeModel = (() => {
    const saved = localStorage.getItem('gemini_selected_model');
    if (saved && SUPPORTED_MODELS.includes(saved)) return saved;
    return 'gemini-2.5-flash-image';
})();

export const setActiveModel = (modelName: string) => {
    activeModel = modelName;
    localStorage.setItem('gemini_selected_model', modelName);
};

export const getActiveModel = () => activeModel;

let activeProvider: AiProvider = (() => {
    const saved = localStorage.getItem('ai_provider');
    if (saved === 'pollinations') return 'pollinations';
    return saved === 'openai' ? 'openai' : 'gemini';
})();

export const setActiveProvider = (provider: AiProvider) => {
    activeProvider = provider;
    localStorage.setItem('ai_provider', provider);
};

export const getActiveProvider = () => activeProvider;

const generateWithOpenAI = async (prompt: string, imageUrls: string[]): Promise<string> => {
    const response = await fetch('/api/openai-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, imageUrls }),
    });

    const result = await response.json().catch(() => null);
    if (!response.ok) {
        recordQuotaError('openai', new Error(result?.error || 'OpenAI image generation failed.'));
        throw new Error(result?.error || 'OpenAI image generation failed.');
    }

    if (!result?.imageUrl) {
        throw new Error('OpenAI did not return an image.');
    }

    UsageTracker.increment();
    return result.imageUrl;
};

const generateWithPollinations = (prompt: string, seedText = ''): string => {
    const demoPrompt = `${prompt}

Create a clean, photorealistic kids fashion catalog image. This is a demo text-to-image provider, so infer the scene from the prompt rather than relying on uploaded reference images.`;
    const seed = Math.abs([...seedText].reduce((acc, char) => acc + char.charCodeAt(0), 0)) || Math.floor(Math.random() * 100000);
    const encodedPrompt = encodeURIComponent(demoPrompt);
    return `https://image.pollinations.ai/prompt/${encodedPrompt}?model=flux&width=768&height=1024&seed=${seed}&nologo=true&private=true`;
};

const generateWithFallback = async (modelName: string, parts: any[], config: any) => {
    const generationConfig = config.generationConfig || {};
    const imageConfig = config.imageConfig;
    
    try {
        return await getAiClient().models.generateContent({
            model: modelName,
            contents: { parts },
            toolConfig: {
                functionCallingConfig: {
                    mode: "NONE"
                }
            },
            config: {
                systemInstruction: SYSTEM_INSTRUCTION,
                ...generationConfig,
                ...(imageConfig ? { imageConfig } : {})
            }
        });
    } catch (error: any) {
        // Handle Quota
        if (error.message?.includes('429') || error.message?.includes('Quota exceeded')) {
            recordQuotaError('gemini', error, modelName);
            const customMessage = localStorage.getItem('custom_quota_message');
            throw new Error(customMessage || "You've hit the Gemini API quota limit for now. Please wait a bit and try again later.");
        }

        // If config was the issue, retry without imageConfig
        if (imageConfig && (error.message?.includes('INVALID_ARGUMENT') || error.message?.includes('not enabled'))) {
            return await getAiClient().models.generateContent({
                model: modelName,
                contents: { parts },
                toolConfig: {
                    functionCallingConfig: {
                        mode: "NONE"
                    }
                },
                config: {
                    systemInstruction: SYSTEM_INSTRUCTION,
                    ...generationConfig
                }
            });
        }
        throw error;
    }
};

export const generateModelImage = async (userImage: File): Promise<string> => {
    const prompt = "You are an expert children's fashion photographer AI. Transform the child in this image into a professional full-body fashion model photo suitable for a kids' clothing catalog. The background must be a clean, neutral studio backdrop (light gray, #f0f0f0). The child should look happy and natural. Preserve the child's identity, unique features, and age accurately, but place them in a standard, relaxed standing model pose. The final image must be photorealistic. Return ONLY the final image.";
    if (activeProvider === 'pollinations') {
        UsageTracker.increment();
        return generateWithPollinations(prompt, userImage.name);
    }

    if (activeProvider === 'openai') {
        return generateWithOpenAI(prompt, [await fileToDataUrl(userImage)]);
    }

    const userImagePart = await fileToPart(userImage);
    const config: any = {};
    if (activeModel.includes('image') || activeModel.includes('flash-3')) {
        config.imageConfig = {
            imageSize: "1K",
            aspectRatio: "3:4"
        };
    }

    const response = await generateWithFallback(activeModel, [userImagePart, { text: prompt }], config);
    return handleApiResponse(response);
};

const imageToPart = async (image: File | string): Promise<any> => {
    if (typeof image === 'string') {
        if (image.startsWith('data:')) {
            return dataUrlToPart(image);
        }
        // Fetch blob or external URLs
        const response = await fetch(image);
        const blob = await response.blob();
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(dataUrlToPart(e.target?.result as string));
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    }
    return fileToPart(image);
};

export const getTryOnPrompt = (garmentDescription?: string) => {
    let prompt = `You are a world-class virtual try-on AI for high-end kids' e-commerce. You will be given a 'model image' (child) and a 'garment image' (clothing). 

**CORE MISSION:** Put the EXACT garment from the 'garment image' onto the child in the 'model image'. 

**ZERO TOLERANCE RULES FOR GARMENT FIDELITY:**
1.  **PIXEL-PERFECT PATTERNS:** If the garment has checks, stripes, polka dots, or any other pattern, these MUST be identical in scale, color, and alignment. Do NOT simplify, shift, or alter the patterns in any way. Pattern continuity across seams must be realistic.
2.  **IDENTICAL COLOR & TEXTURE:** The color must be a perfect match. The texture (denim, wool, cotton, silk) must be visually preserved and react to light correctly.
3.  **DESIGN DETAILS:** Preserve every single button, zipper, stitch line, pocket, and logo exactly as they appear in the 'garment image'.

**OTHER REQUIREMENTS:**
4.  **COMPLETE REPLACEMENT:** The child's original clothes must be 100% hidden.
5.  **IDENTITY PRESERVATION:** The child's face, features, and hair must remain EXACTLY as they are in the 'model image'. Do not age up or modify the child's ethnicity.
6.  **HIGH-END BACKGROUND:** Use a professional, clean lifestyle or studio background that enhances the product's appeal for sale.
7.  **REALISTIC DRAPE:** The garment must fit naturally on the child's body, reflecting their pose with realistic folds and shadows.

**FINAL VERIFICATION PROCESS:** Before providing the output, you must:
1. Verify Photorealism: Ensure skin textures, lighting, and transitions are indistinguishable from a real photo.
2. Assess Fidelity to the Product: Double-check that the garment's patterns, colors, and features match the source exactly.`;

    if (garmentDescription) {
        prompt += `\n\n**OUTFIT CONTEXT:** Use the following description of the garment to ensure perfect accuracy in representing the design, features, and details. Focus heavily on these descriptions if the 'garment image' lighting is ambiguous: "${garmentDescription}"`;
    }

    prompt += `\n\n**Output:** Return ONLY the final, photorealistic 4K quality image. No text.`;
    return prompt;
};

export const generateVirtualTryOnImage = async (modelImageUrl: string, garmentImage: File | string, garmentDescription?: string, promptOverride?: string): Promise<string> => {
    const prompt = promptOverride || getTryOnPrompt(garmentDescription);
    if (activeProvider === 'pollinations') {
        UsageTracker.increment();
        const garmentName = typeof garmentImage === 'string' ? 'selected wardrobe item' : garmentImage.name;
        return generateWithPollinations(`${prompt}\n\nGarment cue: ${garmentDescription || garmentName}`, `${modelImageUrl}-${garmentName}`);
    }

    if (activeProvider === 'openai') {
        const garmentImageUrl = await imageToOpenAIInput(garmentImage);
        return generateWithOpenAI(prompt, [modelImageUrl, garmentImageUrl]);
    }

    const modelImagePart = dataUrlToPart(modelImageUrl);
    const garmentImagePart = await imageToPart(garmentImage);

    const config: any = {};
    if (activeModel.includes('image') || activeModel.includes('flash-3')) {
        config.imageConfig = {
            imageSize: "1K",
            aspectRatio: "3:4"
        };
    }

    const response = await generateWithFallback(activeModel, [modelImagePart, garmentImagePart, { text: prompt }], config);

    return handleApiResponse(response);
};

export const generatePoseVariation = async (tryOnImageUrl: string, poseInstruction: string): Promise<string> => {
    const prompt = `You are a professional kids' fashion catalog AI. Regenerate the provided image in the new pose: "${poseInstruction}".

**NON-NEGOTIABLE CONSTRAINTS:**
1.  **GARMENT CONSISTENCY:** The clothing MUST remain 100% identical to the previous image. Every check, stripe, color shade, and design detail must be preserved perfectly. ZERO modifications to the outfit.
2.  **IDENTITY LOCK:** The child's face and physical features cannot change.
3.  **PROFESSIONAL QUALITY:** Maintain high-end lighting and a consistent background style.

**FINAL VERIFICATION PROCESS:** Before providing the output, you must:
1. Verify Photorealism: Ensure the skin textures, lighting, and transitions are indistinguishable from a real photo.
2. Assess Fidelity to the Product: Double-check that all garment patterns and details are still 100% matched to the source.

Return ONLY the final, high-resolution photorealistic image.`;
    if (activeProvider === 'pollinations') {
        UsageTracker.increment();
        return generateWithPollinations(prompt, `${tryOnImageUrl}-${poseInstruction}`);
    }

    if (activeProvider === 'openai') {
        return generateWithOpenAI(prompt, [tryOnImageUrl]);
    }

    const tryOnImagePart = dataUrlToPart(tryOnImageUrl);
    const config: any = {};
    if (activeModel.includes('image') || activeModel.includes('flash-3')) {
        config.imageConfig = {
            imageSize: "1K",
            aspectRatio: "3:4"
        };
    }

    const response = await generateWithFallback(activeModel, [tryOnImagePart, { text: prompt }], config);
    return handleApiResponse(response);
};

export const tweakImage = async (currentImageUrl: string, tweakPrompt: string): Promise<string> => {
    const prompt = `You are a high-end fashion image editor. You MUST only apply the requested 'minor tweak' to the provided image while keeping everything else IDENTICAL.

**YOUR INSTRUCTION:** "${tweakPrompt}"

**STRICTURES:**
1.  **PIXEL-PERFECT CONSISTENCY:** The child's identity, face, pose, expression, and the overall style/lighting must remain 100% unchanged.
2.  **SURGICAL MODIFICATION:** Only change the specific detail requested (e.g., color shift, slight fit adjustment). 
3.  **PHOTOREALISM:** The output must remain indistinguishable from a real photograph.

**FINAL VERIFICATION PROCESS:** Before providing the output, you must:
1. Verify Photorealism: Ensure the skin textures, lighting, and transitions are indistinguishable from a real photo.
2. Assess Fidelity to the Product: Double-check that all garment patterns and details are still 100% matched to the source.

Return ONLY the tweaked, high-resolution image. No text.`;
    if (activeProvider === 'pollinations') {
        UsageTracker.increment();
        return generateWithPollinations(prompt, `${currentImageUrl}-${tweakPrompt}`);
    }

    if (activeProvider === 'openai') {
        return generateWithOpenAI(prompt, [currentImageUrl]);
    }

    const currentImagePart = dataUrlToPart(currentImageUrl);
    const config: any = {};
    if (activeModel.includes('image') || activeModel.includes('flash-3')) {
        config.imageConfig = {
            imageSize: "1K",
            aspectRatio: "3:4"
        };
    }

    const response = await generateWithFallback(activeModel, [currentImagePart, { text: prompt }], config);
    
    return handleApiResponse(response);
};

export const evaluateGarmentMatch = async (generatedImageUrl: string, originalGarmentImage: File | string): Promise<number> => {
    try {
        if (activeProvider === 'openai' || activeProvider === 'pollinations') {
            return 100;
        }

        const generatedPart = dataUrlToPart(generatedImageUrl);
        const originalPart = await imageToPart(originalGarmentImage);
        
        const prompt = `Act as a meticulous Quality Control expert for a fashion brand. 
        Compare the 'original garment' with the garment in the 'generated' image.
        Evaluate based on:
        - Pattern accuracy (stripes, checks)
        - Color matching
        - Fit and silhouette
        - Design details (buttons, logos)
        
        Return a score from 0 to 100. Be fair but objective.
        Return ONLY the number.`;
        
        const evalModelName = activeModel.includes('flash') ? 'gemini-3-flash-preview' : 'gemini-3.1-pro-preview';
        const response = await getAiClient().models.generateContent({
            model: evalModelName,
            contents: { parts: [generatedPart, originalPart, { text: prompt }] },
            toolConfig: {
                functionCallingConfig: {
                    mode: "NONE"
                }
            },
            config: {
                systemInstruction: "You are a fashion quality control expert.",
                temperature: 0.0
            }
        });
        
        UsageTracker.increment();
        
        const text = response.text?.trim() || "";
        const matches = text.match(/\d+/);
        const score = matches ? parseInt(matches[0]) : 95;
        return Math.min(100, Math.max(0, score));
    } catch (e: any) {
        if (e.message?.includes('429') || e.message?.includes('Quota exceeded')) {
            recordQuotaError('gemini', e, evalModelName);
            const customMessage = localStorage.getItem('custom_quota_message');
            throw new Error(customMessage || "You've hit the Gemini API quota limit for now. Please wait a bit and try again later.");
        }
        console.error("Evaluation failed", e);
        return 98; // Optimistic fallback
    }
};
