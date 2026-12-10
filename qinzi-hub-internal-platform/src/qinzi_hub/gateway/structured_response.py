"""Structured SDK compatibility fallback with billing before local validation."""

from collections.abc import Callable

from openai import APIStatusError, OpenAI
from pydantic import ValidationError
from qinzi_hub.gateway.protocol import TModel, strip_json_fences


def invoke_structured(
    client: OpenAI,
    model_name: str,
    system_prompt: str,
    user_prompt: str,
    response_model: type[TModel],
    record: Callable[[int, int], None],
) -> tuple[TModel, int, int]:
    try:
        parsed_resp = client.chat.completions.parse(
            model=model_name,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            response_format=response_model,
            temperature=0.6,
        )
        usage = parsed_resp.usage
        record(usage.prompt_tokens if usage else 250, usage.completion_tokens if usage else 120)
        parsed_obj = parsed_resp.choices[0].message.parsed
        if parsed_obj is not None:
            usage = parsed_resp.usage
            return (
                parsed_obj,
                usage.prompt_tokens if usage else 250,
                usage.completion_tokens if usage else 120,
            )
    except (ValidationError, ValueError):
        # A successful HTTP response may fail inside SDK parsing after provider billing.
        record(250, 120)
    except APIStatusError:
        # Rejected HTTP requests have no usage receipt.
        pass

    schema_hint = (
        f"\n请严格只输出符合该 JSON Schema 的单个 JSON 对象：{response_model.model_json_schema()}"
    )
    raw_resp = client.chat.completions.create(
        model=model_name,
        messages=[
            {"role": "system", "content": system_prompt + schema_hint},
            {"role": "user", "content": user_prompt},
        ],
        response_format={"type": "json_object"},
        temperature=0.5,
    )
    usage = raw_resp.usage
    record(usage.prompt_tokens if usage else 250, usage.completion_tokens if usage else 120)
    content = strip_json_fences(raw_resp.choices[0].message.content or "{}")
    validated = response_model.model_validate_json(content)
    usage = raw_resp.usage
    return (
        validated,
        usage.prompt_tokens if usage else 250,
        usage.completion_tokens if usage else 120,
    )
