"use client";

import { useState } from "react";
import { ArrowUpRight, Bell, CheckCheck, CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { type Notice, type Tone, dateTime } from "./domain";
import { Button, Empty, Modal, Tabs } from "./ui";

const toneIcons = {
  danger: CircleAlert,
  warning: TriangleAlert,
  success: CircleCheck,
  info: Info,
  neutral: Bell,
};
const toneLabels: Record<Tone, string> = {
  danger: "Kritis",
  warning: "Perlu perhatian",
  success: "Selesai",
  info: "Informasi",
  neutral: "Pembaruan",
};

export function NotificationInbox({
  notices,
  userId,
  onClose,
  onMarkAll,
  onOpen,
  canOpen,
  needsAttention,
}: {
  notices: Notice[];
  userId: string;
  onClose: () => void;
  onMarkAll: () => void;
  onOpen: (notice: Notice) => void;
  canOpen: (notice: Notice) => boolean;
  needsAttention: (notice: Notice) => boolean;
}) {
  const [filter, setFilter] = useState("all");
  const unread = notices.filter((n) => !n.readBy.includes(userId)).length;
  const filtered = filter === "unread" ? notices.filter((n) => !n.readBy.includes(userId)) : notices;
  const priority = filtered
    .filter((n) => !n.readBy.includes(userId) && ["warning", "danger"].includes(n.tone) && needsAttention(n))
    .sort((a, b) => Number(b.tone === "danger") - Number(a.tone === "danger"));
  const priorityIds = new Set(priority.map((n) => n.id));
  const groups = [
    { name: "Perlu perhatian", items: priority },
    {
      name: priority.length ? "Pembaruan lain" : "Terbaru",
      items: filtered.filter((n) => !priorityIds.has(n.id)),
    },
  ];
  return (
    <Modal
      inbox
      title="Notifikasi"
      subtitle={unread ? unread + " belum dibaca" : "Semua notifikasi telah dibaca"}
      onClose={onClose}
      footer={
        <Button icon={CheckCheck} disabled={!unread} onClick={onMarkAll}>
          Tandai semua dibaca
        </Button>
      }
    >
      <Tabs
        tabs={[
          { key: "all", label: "Semua" },
          { key: "unread", label: "Belum dibaca", count: unread },
        ]}
        value={filter}
        onChange={setFilter}
      />
      {filtered.length === 0 ? (
        <Empty
          title={filter === "unread" ? "Kotak masuk sudah terbaca" : "Belum ada notifikasi"}
          text={
            filter === "unread"
              ? "Pemberitahuan baru akan tampil di sini."
              : "Alarm stok dan perubahan transaksi akan tampil di sini."
          }
        />
      ) : (
        <div className="inbox-stream">
          {groups
            .filter((g) => g.items.length)
            .map((g) => (
              <section key={g.name}>
                <h3>
                  {g.name} <span>{g.items.length}</span>
                </h3>
                <ul>
                  {g.items.map((n) => {
                    const Icon = toneIcons[n.tone];
                    const fresh = !n.readBy.includes(userId);
                    const link = canOpen(n);
                    return (
                      <li key={n.id}>
                        <button
                          className={"inbox-entry inbox-" + n.tone + (fresh ? " inbox-unread" : "")}
                          type="button"
                          onClick={() => onOpen(n)}
                        >
                          <span className="inbox-symbol">
                            <Icon size={18} />
                          </span>
                          <span className="inbox-entry-copy">
                            <span className="inbox-meta">
                              <span>{toneLabels[n.tone]}</span>
                              <time dateTime={n.at}>{dateTime(n.at)}</time>
                            </span>
                            <strong>{n.title}</strong>
                            <span>{n.body}</span>
                            <span className="inbox-link">
                              {link ? "Buka detail" : "Tandai dibaca"}{" "}
                              {link ? <ArrowUpRight size={13} /> : <CheckCheck size={13} />}
                            </span>
                          </span>
                          {fresh && <i className="inbox-unread-mark" aria-label="Belum dibaca" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
        </div>
      )}
    </Modal>
  );
}
