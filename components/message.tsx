import React from "react";
import Markdown from "markdown-to-jsx";
import cx from "@/utils/cx";
import type { UIMessage } from "ai";
import UpstashLogo from "@/components/upstash-logo";
import { IconUser } from "@tabler/icons-react";

const getMessageText = (parts: UIMessage["parts"]) =>
  parts
    .filter((part) => part.type === "text")
    .map((part) => {
      if (typeof part === "string") {
        return part;
      }
      return part.text ?? "";
    })
    .join("");

const Message: React.FC<UIMessage> = ({ parts, role }) => {
  const isUser = role === "user";
  const content = getMessageText(parts);

  return (
    <article
      className={cx(
        "mb-4 flex items-start gap-4 p-4 md:p-5 rounded-2xl",
        isUser ? "flex-row-reverse text-right" : "bg-emerald-50"
      )}
    >
      <Avatar isUser={isUser} />
      <Markdown
        className={cx(
          "py-1.5 md:py-1 space-y-4",
          isUser ? "font-semibold" : ""
        )}
        options={{
          overrides: {
            ol: ({ children }) => <ol className="list-decimal">{children}</ol>,
            ul: ({ children }) => <ul className="list-disc">{children}</ul>,
            a: ({ href, children }) => (
              <a href={href} className="text-blue-600 underline" target="_blank">
                {children}
              </a>
            ),
          },
        }}
      >
        {content}
      </Markdown>
    </article>
  );
};

const Avatar: React.FC<{ isUser?: boolean; className?: string }> = ({
  isUser = false,
  className,
}) => {
  return (
    <div
      className={cx(
        "flex items-center justify-center size-8 shrink-0 rounded-full",
        isUser ? "bg-gray-200 text-gray-700" : "bg-emerald-950",
        className
      )}
    >
      {isUser ? <IconUser size={20} /> : <UpstashLogo />}
    </div>
  );
};

export default Message;
export { Avatar as AvatarComponent };
