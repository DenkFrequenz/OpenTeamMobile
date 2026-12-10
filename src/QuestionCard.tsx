import { useId, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import {
  resolvedWidgetAnswers,
  widgetOptionValue,
  widgetResponseValue,
  type RichMessageProjection,
} from "../vendor/packages/product-core/src/rich-messages";
import { t } from "./locale";
import { MarkdownPreview } from "./MarkdownPreview";
import { api, replaceMessage } from "./store";
import { Button, ErrorBox, Field, useAction } from "./ui";

export function QuestionCard({
  messageId,
  question,
}: {
  messageId: string;
  question: Extract<RichMessageProjection, { kind: "widget" }>;
}) {
  const id = useId(),
    action = useAction();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [custom, setCustom] = useState(false),
    [text, setText] = useState("");
  const { widget, state, respondedValue } = question;
  const response = widgetResponseValue(widget, selected, custom ? text : "");
  const shortOptions = widget.options.every(
    (o) => o.label.length <= 32 && !o.description,
  );

  return (
    <section className={`question-card${state !== "active" ? " question-resolved" : ""}`} aria-labelledby={id}>
      <h3 id={id} className="question-prompt">
        <MarkdownPreview text={widget.prompt} />
      </h3>
      {state !== "active" ? (
        <div className="question-result" role="status">
            {state === "responded" ? (
              <p className="question-answer">
                <MarkdownPreview
                  text={resolvedWidgetAnswers(widget, respondedValue ?? "")
                    .map((a) => a.label)
                    .join(" · ")}
                />
              </p>
            ) : null}
            <span className="question-state">
              {state === "responded" ? <CheckCircle2 size={14} aria-hidden="true" /> : null}
              {t(state === "responded" ? "Beantwortet" : "Übersprungen")}
            </span>
        </div>
      ) : (
        <form
          className="question-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!response.trim() || action.busy) return;
            void action.run(async () => {
              const result = await api().respondToWidget(messageId, response);
              await replaceMessage(result.message);
            });
          }}
        >
          {widget.helpText ? (
            <p className="question-help">
              <MarkdownPreview text={widget.helpText} />
            </p>
          ) : null}
          <div
            className={`question-options${shortOptions ? " short-options" : ""}`}
            role="group"
            aria-labelledby={id}
          >
            {widget.options.map((option, index) => {
              const value = widgetOptionValue(option);
              return (
                <label
                  key={index}
                  className={`question-option${selected.has(value) ? " selected" : ""}${option.style === "danger" ? " danger" : ""}`}
                >
                  <input
                    type={widget.multiSelect ? "checkbox" : "radio"}
                    name={id}
                    value={value}
                    checked={selected.has(value)}
                    disabled={action.busy}
                    onChange={(e) => {
                      const next = new Set(widget.multiSelect ? selected : []);
                      if (e.target.checked) next.add(value);
                      else next.delete(value);
                      setSelected(next);
                      if (!widget.multiSelect) setCustom(false);
                    }}
                  />
                  <span>
                    <MarkdownPreview text={option.label} />
                    {option.description ? (
                      <small>
                        <MarkdownPreview text={option.description} />
                      </small>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </div>
          {widget.allowCustom ? (
            <div className="question-custom">
              <label
                className={`question-option custom-option${custom ? " selected" : ""}`}
              >
                <input
                  type={widget.multiSelect ? "checkbox" : "radio"}
                  name={id}
                  checked={custom}
                  disabled={action.busy}
                  onChange={(e) => {
                    setCustom(e.target.checked);
                    if (!widget.multiSelect) setSelected(new Set());
                  }}
                />
                <span>{t("Eigene Antwort")}</span>
              </label>
              {custom ? (
                <Field label={t("Deine Antwort")}>
                  <textarea
                    rows={2}
                    maxLength={20000}
                    value={text}
                    autoFocus
                    disabled={action.busy}
                    onChange={(e) => setText(e.target.value)}
                  />
                </Field>
              ) : null}
            </div>
          ) : null}
          <ErrorBox error={action.error} />
          <div className="question-actions">
            <Button
              type="button"
              variant="ghost"
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  const result = await api().dismissWidget(messageId);
                  await replaceMessage(result.message);
                })
              }
            >
              {t("Überspringen")}
            </Button>
            <Button
              type="submit"
              busy={action.busy}
              disabled={!response.trim()}
            >
              {t("Antwort senden")}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
