import { t, locale } from "./locale";
import { ReadAloudActions } from "./ReadAloud";
import { RichCards } from "./RichCards";
import { projectRichMessage } from "../vendor/packages/product-core/src/rich-messages";
import { markdownToPlainText } from "../vendor/packages/contracts/src/message-preview";
import { DeletionDialog } from "./DeletionDialog";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkChatBreaks } from "./remark-chat-breaks";
import {
  Copy,
  Download,
  FileText,
  Reply,
  CheckCheck,
  Share2,
  ExternalLink,
  Monitor,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import {
  attachments,
  metadata,
  fileSize,
  type ChannelMessageView,
  type AssetRef,
} from "./model";
import {
  api,
  assetBlob,
  getState,
  replaceMessage,
  request,
  toast,
  updateDraft,
} from "./store";
import {
  bytesToBase64,
  friendlyError,
  isNative,
  native,
  openLink,
  platformFetch,
  saveBlob,
} from "./platform";
import { Button, ErrorBox, IconButton, Sheet, useAction } from "./ui";
function Code({ children, className, ...props }: React.ComponentProps<"code">) {
  return (
    <code className={className} {...props}>
      {children}
    </code>
  );
}
export function Markdown({ text }: { text: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkChatBreaks]}
        skipHtml
        components={{
          code: Code,
          a: ({ href, children }) => (
            <a
              href={href}
              onClick={(e) => {
                e.preventDefault();
                if (href)
                  void openLink(href).catch((e) => toast(friendlyError(e)));
              }}
            >
              {children}
              <ExternalLink size={11} />
            </a>
          ),
          img: ({ src, alt }) => (
            <button
              className="inline-link"
              onClick={() =>
                src &&
                void openLink(String(src)).catch((e) => toast(friendlyError(e)))
              }
            >
              {t("Bild \u00F6ffnen:") + " "}
              {alt || t("Verlinktes Bild")}
            </button>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
export function FileCard({
  asset,
  small = false,
}: {
  asset: AssetRef;
  small?: boolean;
}) {
  const [url, setUrl] = useState(""),
    [thumbnail, setThumbnail] = useState(""),
    [preview, setPreview] = useState(false);
  const a = useAction();
  useEffect(() => {
    let canceled = false,
      objectUrl = "";
    const controller = new AbortController();
    setThumbnail("");
    setUrl("");
    setPreview(false);
    if (asset.kind === "image")
      void assetBlob(asset, { preview: true, signal: controller.signal })
        .then((b) => {
          if (!canceled) {
            objectUrl = URL.createObjectURL(b);
            setThumbnail(objectUrl);
          }
        })
        .catch(() => {});
    return () => {
      canceled = true;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [asset.assetId]);
  async function view() {
    await a.run(async () => {
      if (asset.kind === "pdf" && isNative) {
        const b = await assetBlob(asset);
        await native.previewPdf({
          base64: bytesToBase64(new Uint8Array(await b.arrayBuffer())),
          name: asset.fileName,
        });
        return;
      }
      if (!url) {
        const b = await assetBlob(asset);
        setUrl(URL.createObjectURL(b));
      }
      setPreview(true);
    });
  }
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return (
    <>
      <button
        className={`file-card ${small ? "small" : ""}`}
        disabled={a.busy}
        aria-busy={a.busy}
        onClick={() => void view()}
      >
        {thumbnail && asset.kind === "image" ? (
          <img src={thumbnail} alt={asset.alt || asset.fileName} />
        ) : (
          <div className="file-symbol">
            <FileText size={22} />
          </div>
        )}
        <span>
          <strong>{asset.fileName}</strong>
          <small>
            {fileSize(asset.byteSize)} · {asset.kind.toUpperCase()}
          </small>
        </span>
      </button>
      <ErrorBox error={a.error} />
      {preview ? (
        <Sheet title={asset.fileName} onClose={() => setPreview(false)} wide>
          <div className="file-preview">
            {asset.kind === "image" ? (
              <img src={url} alt={asset.alt || asset.fileName} />
            ) : asset.kind === "audio" ? (
              <audio controls src={url} />
            ) : asset.kind === "video" ? (
              <video controls playsInline src={url} />
            ) : asset.kind === "pdf" && !isNative ? (
              <iframe title={asset.fileName} src={url} />
            ) : (
              <p>
                {t(
                  "Diese Datei kannst du speichern oder mit einer passenden App \u00F6ffnen.",
                )}
              </p>
            )}
          </div>
          <div className="actions">
            <Button
              busy={a.busy}
              onClick={() =>
                void a.run(async () =>
                  saveBlob(await assetBlob(asset), asset.fileName),
                )
              }
            >
              <Download size={18} />
              {t("Speichern")}
            </Button>
            <Button
              variant="secondary"
              disabled={a.busy}
              onClick={() =>
                void a.run(async () =>
                  saveBlob(await assetBlob(asset), asset.fileName, true),
                )
              }
            >
              <Share2 size={18} />
              {t("\u00D6ffnen / teilen")}
            </Button>
          </div>
          <ErrorBox error={a.error} />
        </Sheet>
      ) : null}
    </>
  );
}
export function Message({
  message,
  onScreen,
}: {
  message: ChannelMessageView;
  onScreen: (botId: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const mine = message.sender === "user",
    s = getState(),
    bot = s.bootstrap?.bots.find((b) => b.id === message.senderBotId),
    m = metadata(message);
  const question = projectRichMessage(message);
  const isQuestion = question?.kind === "widget";
  const files = attachments(message);
  const content =
    (m.type === "attachment" &&
      files.length === 1 &&
      message.content.trim() === files[0].fileName) ||
    (isQuestion &&
    markdownToPlainText(message.content) ===
      markdownToPlainText(question.widget.prompt))
      ? ""
      : message.content;
  const replyId = typeof m.replyTo === "string" ? m.replyTo : null;
  const parent = replyId
    ? s.messages[message.channelId]?.find((x) => x.id === replyId)
    : null;
  return (
    <article
      className={`message ${mine ? "mine" : message.sender === "system" ? "system" : "theirs"}${isQuestion ? " has-question" : ""}`}
      data-message-id={message.id}
    >
      <div className="message-name">
        {mine
          ? t("Du")
          : (bot?.name ?? (message.sender === "system" ? "OpenTeam" : "Agent"))}
      </div>
      <div className="bubble">
        {parent ? (
          <blockquote className="reply-preview">
            {parent.content.slice(0, 180)}
          </blockquote>
        ) : null}
        {content ? <Markdown text={content} /> : null}
        {files.map((a) => (
          <FileCard key={a.assetId} asset={a} />
        ))}
        <RichCards message={message} onScreen={onScreen} />
        <div className="message-footer">
          <time dateTime={message.createdAt}>
            {new Date(message.createdAt).toLocaleTimeString(locale(), {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
          {mine ? <CheckCheck size={14} /> : null}
        </div>
      </div>
      <div className="message-actions">
        <ReadAloudActions messageId={message.channelId + ":" + message.id} text={[content, isQuestion ? question.widget.prompt : ""].filter(Boolean).join("\n\n")} />
        <IconButton
          label={t("Auf Nachricht antworten")}
          onClick={() =>
            updateDraft(message.channelId, { replyTo: message.id })
          }
        >
          <Reply size={15} />
        </IconButton>
        <IconButton
          label={t("Nachricht kopieren")}
          onClick={() =>
            void navigator.clipboard
              .writeText(message.content)
              .then(() => toast(t("Nachricht kopiert.")))
              .catch(() =>
                toast(t("Kopieren wurde vom Ger\u00E4t nicht erlaubt.")),
              )
          }
        >
          <Copy size={15} />
        </IconButton>
        <IconButton
          label={t("Mit Daumen hoch reagieren")}
          onClick={() =>
            void api()
              .reactToMessage(message.id, "👍")
              .then((r) => replaceMessage(r.message))
              .catch((e) => toast(friendlyError(e)))
          }
        >
          <ThumbsUp size={15} />
        </IconButton>
        <IconButton
          label={t("Nachricht f\u00FCr mich l\u00F6schen")}
          onClick={() => setDeleting(true)}
        >
          <Trash2 size={16} />
        </IconButton>
      </div>
      {deleting ? (
        <DeletionDialog
          target={{ kind: "message", message }}
          onClose={() => setDeleting(false)}
        />
      ) : null}
    </article>
  );
}
