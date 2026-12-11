"use client";

import { useCallback, useEffect, useState } from "react";
import { App, Button, Card, Checkbox, Empty, Input, Popconfirm, Segmented, Space, Table, Tag, Tooltip, Typography, Upload } from "antd";
import {
  DeleteOutlined, DownloadOutlined, EyeOutlined, FileExcelOutlined, FileImageOutlined, FileOutlined, FilePdfOutlined,
  FileZipOutlined, InboxOutlined, PlaySquareOutlined, ReloadOutlined,
} from "@ant-design/icons";
import { GOLD, fmtDateTime, roundLabel } from "./meta";
import { uploadWithProgress, fileProblem, formatBytes, PREVIEWABLE, fileKind } from "@/lib/fileUpload";

const { Text } = Typography;
const ICONS = {
  image: FileImageOutlined,
  pdf: FilePdfOutlined,
  sheet: FileExcelOutlined,
  archive: FileZipOutlined,
  media: PlaySquareOutlined,
  doc: FileOutlined,
};

/** Hook: the files of one project (all its months / rounds). */
export function useProjectFiles(orderId) {
  const [state, setState] = useState({ files: [], limits: null, loading: true });
  const load = useCallback(async () => {
    if (!orderId) return;
    setState((s) => ({ ...s, loading: true }));
    try {
      const res = await fetch(`/api/admin/client-orders/${orderId}/files`, { cache: "no-store" });
      const json = await res.json();
      setState({ files: json.data || [], limits: json.limits || null, loading: false });
    } catch {
      setState((s) => ({ ...s, loading: false }));
    }
  }, [orderId]);
  useEffect(() => {
    load();
  }, [load]);
  return { ...state, reload: load };
}

export default function FilesTab({ order, files, limits, loading, reload, onChanged }) {
  const { message } = App.useApp();
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [who, setWho] = useState("all");
  const [uploading, setUploading] = useState([]);
  const [removing, setRemoving] = useState(null);

  const multiRound = new Set(files.map((f) => f.order?._id)).size > 1 || (order.cycle || 1) > 1;
  const visible = files.filter((f) => who === "all" || f.uploadedBy === who);
  const fromClient = files.filter((f) => f.uploadedBy === "client").length;

  const remove = async (f) => {
    setRemoving(f._id);
    try {
      const res = await fetch(`/api/admin/files/${f._id}`, { method: "DELETE" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Could not remove the file");
      message.success("File removed");
      reload();
      onChanged?.();
    } catch (err) {
      message.error(err.message);
    } finally {
      setRemoving(null);
    }
  };

  const columns = [
    {
      title: "File",
      key: "name",
      render: (_, f) => {
        const Icon = ICONS[fileKind(f.ext)] || FileOutlined;
        const href = `/api/admin/files/${f._id}`;
        const canPreview = PREVIEWABLE.includes(f.ext);
        return (
          <Space align="start" size={12}>
            <Icon style={{ fontSize: 24, color: f.uploadedBy === "team" ? GOLD : "#1677ff", marginTop: 2 }} />
            <div style={{ minWidth: 0 }}>
              <a href={canPreview ? `${href}?inline=1` : href} target={canPreview ? "_blank" : undefined} rel="noopener noreferrer" style={{ fontWeight: 600, wordBreak: "break-all" }}>
                {f.name}
              </a>
              <div style={{ fontSize: 12, color: "#888" }}>
                {formatBytes(f.size)} · {f.ext.toUpperCase()}
                {multiRound && f.order?.orderNumber ? ` · ${roundLabel(f.order) || "Round 1"} (${f.order.orderNumber})` : ""}
              </div>
              {f.note && <div style={{ fontSize: 13, color: "#555", fontStyle: "italic", marginTop: 2 }}>{f.note}</div>}
            </div>
          </Space>
        );
      },
    },
    {
      title: "Shared by",
      key: "by",
      width: 190,
      render: (_, f) => (
        <div>
          {f.uploadedBy === "client" ? <Tag color="blue">Client</Tag> : <Tag color="gold">Our team</Tag>}
          <div style={{ fontSize: 12, color: "#888", marginTop: 2 }}>{f.uploaderName}</div>
        </div>
      ),
    },
    { title: "Date", key: "date", width: 170, render: (_, f) => fmtDateTime(f.createdAt) },
    {
      title: "",
      key: "actions",
      width: 130,
      align: "right",
      render: (_, f) => (
        <Space size={4}>
          {PREVIEWABLE.includes(f.ext) && (
            <Tooltip title="Open">
              <Button size="small" icon={<EyeOutlined />} href={`/api/admin/files/${f._id}?inline=1`} target="_blank" />
            </Tooltip>
          )}
          <Tooltip title="Download">
            <Button size="small" icon={<DownloadOutlined />} href={`/api/admin/files/${f._id}`} download />
          </Tooltip>
          <Popconfirm
            title="Remove this file?"
            description={f.uploadedBy === "client" ? "The client uploaded this file. It will be removed for them too." : "The client will no longer see this file."}
            okText="Remove"
            okButtonProps={{ danger: true }}
            onConfirm={() => remove(f)}
          >
            <Tooltip title="Remove">
              <Button size="small" danger icon={<DeleteOutlined />} loading={removing === f._id} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card title="Share files with the client">
        <Upload.Dragger
          multiple
          accept={limits?.extensions?.map((e) => `.${e}`).join(",")}
          fileList={uploading}
          onChange={({ fileList }) => setUploading(fileList.filter((f) => f.status !== "done"))}
          beforeUpload={(file) => {
            const problem = fileProblem(file, limits);
            if (problem) {
              message.error(problem, 5);
              return Upload.LIST_IGNORE;
            }
            return true;
          }}
          customRequest={async ({ file, onProgress, onSuccess, onError }) => {
            try {
              const data = await uploadWithProgress(`/api/admin/client-orders/${order._id}/files?notify=${notify ? 1 : 0}`, file, {
                note: note.trim(),
                onProgress: (percent) => onProgress({ percent }),
              });
              onSuccess(data);
              message.success(`${file.name} shared with the client`);
              setNote("");
              reload();
              onChanged?.();
            } catch (err) {
              message.error(err.message);
              onError(err);
            }
          }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined style={{ color: GOLD }} />
          </p>
          <p className="ant-upload-text">Drop files here or click to browse</p>
          <p className="ant-upload-hint">
            Deliverables, reports, contracts, designs… up to {limits?.maxMb || 4} MB each. The client can download them from their dashboard.
          </p>
        </Upload.Dragger>
        <Space direction="vertical" style={{ width: "100%", marginTop: 12 }}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Note for the client (optional), e.g. Final report for November" />
          <Checkbox checked={notify} onChange={(e) => setNotify(e.target.checked)}>
            Email the client when we share a file
          </Checkbox>
        </Space>
      </Card>

      <Card
        title={`Project files (${files.length})`}
        extra={
          <Space wrap>
            <Segmented
              size="small"
              value={who}
              onChange={setWho}
              options={[
                { value: "all", label: "All" },
                { value: "client", label: `From client (${fromClient})` },
                { value: "team", label: `From us (${files.length - fromClient})` },
              ]}
            />
            <Button size="small" icon={<ReloadOutlined />} onClick={reload} loading={loading} />
          </Space>
        }
        styles={{ body: { padding: 0 } }}
      >
        <Table
          rowKey="_id"
          size="middle"
          loading={loading}
          columns={columns}
          dataSource={visible}
          pagination={visible.length > 20 ? { pageSize: 20 } : false}
          scroll={{ x: 720 }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No files on this project yet" /> }}
        />
        <Text type="secondary" style={{ display: "block", padding: "10px 16px", fontSize: 12 }}>
          Files are kept for the whole project, so every month / round sees them. Only you and this client can open them.
        </Text>
      </Card>
    </Space>
  );
}
