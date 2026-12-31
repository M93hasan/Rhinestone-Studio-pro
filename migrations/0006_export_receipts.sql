-- One charge per successful authorization. No design or file data.
CREATE TABLE export_receipts (
  license_id TEXT NOT NULL REFERENCES licenses(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  PRIMARY KEY (license_id, request_id)
);
CREATE INDEX export_receipt_expiry ON export_receipts(issued_at);
CREATE TRIGGER charge_export AFTER INSERT ON export_receipts
BEGIN
  UPDATE licenses SET downloads_used = downloads_used + 1, updated_at = NEW.issued_at
    WHERE id = NEW.license_id;
END;
