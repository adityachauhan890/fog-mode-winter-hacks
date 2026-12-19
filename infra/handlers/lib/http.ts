import type { APIGatewayProxyResultV2 } from "aws-lambda";

const CORS_HEADERS = {
  "content-type": "application/json",
  "access-control-allow-origin": "*",
};

export function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(body),
  };
}

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

export function errorResponse(error: unknown): APIGatewayProxyResultV2 {
  if (error instanceof HttpError) {
    return jsonResponse(error.statusCode, { error: error.message });
  }
  console.error(error);
  return jsonResponse(500, { error: "Internal server error" });
}
