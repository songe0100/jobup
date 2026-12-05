import { NextResponse } from "next/server";

type GeneratedQuestion = { type: string; level: string; title: string; body: string; choices: string[]; answer: string; explanation: string; process: string[]; concept: string };
type GeneratedFeedback = { errorCause: string; guidingQuestion: string; hint: string; reflection: string };
type GeneratedVerification = { valid: boolean; reason: string };

function cleanJson(text: string) {
  return text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/, "").trim();
}

function isQuestion(value: unknown): value is GeneratedQuestion {
  if (!value || typeof value !== "object") return false;
  const question = value as Partial<GeneratedQuestion>;
  return typeof question.type === "string" && typeof question.level === "string" && typeof question.title === "string" && typeof question.body === "string" && Array.isArray(question.choices) && question.choices.length >= 2 && typeof question.answer === "string" && question.choices.includes(question.answer) && typeof question.explanation === "string" && Array.isArray(question.process) && question.process.length > 0 && typeof question.concept === "string";
}

function isFeedback(value: unknown): value is GeneratedFeedback {
  if (!value || typeof value !== "object") return false;
  const feedback = value as Partial<GeneratedFeedback>;
  return typeof feedback.errorCause === "string" && typeof feedback.guidingQuestion === "string" && typeof feedback.hint === "string" && typeof feedback.reflection === "string";
}

function isVerification(value: unknown): value is GeneratedVerification {
  if (!value || typeof value !== "object") return false;
  const verification = value as Partial<GeneratedVerification>;
  return typeof verification.valid === "boolean" && typeof verification.reason === "string";
}

// Gemini 호출은 이 서버 라우트에서만 수행합니다. 클라이언트에는 GEMINI_API_KEY를 전달하지 않습니다.
export async function POST(request: Request) {
  const body = await request.json() as { kind?: "question" | "feedback" | "verify"; prompt?: string; fallback?: GeneratedQuestion | GeneratedFeedback | GeneratedVerification };
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    if (body.kind === "feedback") return NextResponse.json({ demo: true, feedback: body.fallback, message: "데모 모드에서는 내장 피드백을 사용합니다." });
    if (body.kind === "verify") return NextResponse.json({ demo: true, verification: body.fallback, message: "데모 모드에서는 내장 검증 결과를 사용합니다." });
    return NextResponse.json({ demo: true, question: body.fallback, message: "데모 모드에서는 내장 유사 문항을 사용합니다." });
  }
  if (!body.prompt) return NextResponse.json({ error: "생성 요청 내용이 없습니다." }, { status: 400 });
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts: [{ text: body.prompt }] }], generationConfig: { temperature: 0.8, responseMimeType: "application/json" } }) });
  if (!response.ok) return NextResponse.json({ error: "Gemini 요청에 실패했습니다.", ...(body.kind === "feedback" ? { feedback: body.fallback } : body.kind === "verify" ? { verification: body.fallback } : { question: body.fallback }) }, { status: 502 });
  const result = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const text = result.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return NextResponse.json({ error: "생성된 결과가 없습니다.", ...(body.kind === "feedback" ? { feedback: body.fallback } : body.kind === "verify" ? { verification: body.fallback } : { question: body.fallback }) }, { status: 502 });
  try {
    const generated = JSON.parse(cleanJson(text));
    if (body.kind === "feedback") return isFeedback(generated) ? NextResponse.json({ demo: false, feedback: generated }) : NextResponse.json({ error: "피드백 형식이 올바르지 않습니다.", feedback: body.fallback }, { status: 502 });
    if (body.kind === "verify") return isVerification(generated) ? NextResponse.json({ demo: false, verification: generated }) : NextResponse.json({ error: "검증 형식이 올바르지 않습니다.", verification: body.fallback }, { status: 502 });
    return isQuestion(generated) ? NextResponse.json({ demo: false, question: generated }) : NextResponse.json({ error: "문항 형식이 올바르지 않습니다.", question: body.fallback }, { status: 502 });
  } catch {
    return NextResponse.json({ error: "생성 결과를 변환하지 못했습니다.", ...(body.kind === "feedback" ? { feedback: body.fallback } : body.kind === "verify" ? { verification: body.fallback } : { question: body.fallback }) }, { status: 502 });
  }
}
