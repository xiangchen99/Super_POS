use std::{
    io::Write,
    net::{TcpStream, ToSocketAddrs},
    process::{Command, Stdio},
    time::Duration,
};

use golden_dragon_core::{Cents, Order, OrderDetails, Payment, SalesReport, Status};

const INIT: &[u8] = &[0x1B, 0x40];
const ALIGN_LEFT: &[u8] = &[0x1B, 0x61, 0x00];
const ALIGN_CENTER: &[u8] = &[0x1B, 0x61, 0x01];
const BOLD_ON: &[u8] = &[0x1B, 0x45, 0x01];
const BOLD_OFF: &[u8] = &[0x1B, 0x45, 0x00];
const SIZE_NORMAL: &[u8] = &[0x1D, 0x21, 0x00];
const SIZE_LARGE: &[u8] = &[0x1D, 0x21, 0x11];
const CUT_PARTIAL: &[u8] = &[0x1D, 0x56, 0x42, 0x03];
const DRAWER_KICK: [u8; 5] = [0x1B, 0x70, 0x00, 0x19, 0xFA];
const LINE_WIDTH: usize = 32;
const IO_TIMEOUT: Duration = Duration::from_secs(3);

pub fn drawer_kick_bytes() -> Vec<u8> {
    DRAWER_KICK.to_vec()
}

pub fn test_slip_bytes(target: &str) -> Vec<u8> {
    let mut out = Vec::new();
    out.extend_from_slice(INIT);
    out.extend_from_slice(ALIGN_CENTER);
    out.extend_from_slice(BOLD_ON);
    out.extend_from_slice(SIZE_LARGE);
    line(&mut out, "Golden Dragon");
    out.extend_from_slice(SIZE_NORMAL);
    out.extend_from_slice(BOLD_OFF);
    line(&mut out, "Printer Test Slip");
    out.extend_from_slice(ALIGN_LEFT);
    divider(&mut out);
    row(&mut out, "Target", target);
    row(&mut out, "Status", "OK");
    divider(&mut out);
    out.extend_from_slice(ALIGN_CENTER);
    line(&mut out, "Ready for POS printing");
    out.extend_from_slice(b"\n\n\n");
    out.extend_from_slice(CUT_PARTIAL);
    out
}

pub fn order_receipt_bytes(order: &Order, demo: bool, open_drawer: bool) -> Vec<u8> {
    let mut out = Vec::new();
    out.extend_from_slice(INIT);
    out.extend_from_slice(ALIGN_CENTER);
    out.extend_from_slice(BOLD_ON);
    out.extend_from_slice(SIZE_LARGE);
    line(&mut out, "Golden Dragon");
    out.extend_from_slice(SIZE_NORMAL);
    out.extend_from_slice(BOLD_OFF);
    if demo {
        line(&mut out, "*** DEMO RECEIPT ***");
    }
    line(&mut out, &format!("Order #{}", order.number));
    line(&mut out, details_label(&order.saved.ticket.details));
    out.extend_from_slice(ALIGN_LEFT);
    push_customer_block(&mut out, &order.saved.ticket.details);
    divider(&mut out);
    for item in &order.saved.ticket.lines {
        let mod_sum: i64 = item.modifiers.iter().map(|m| m.price.0).sum();
        let ext = Cents((item.unit_price.0 + mod_sum) * i64::from(item.quantity));
        let left = format!("{}x {}", item.quantity, item.name);
        row(&mut out, &left, &money(ext));
        for modifier in &item.modifiers {
            if modifier.price.0 == 0 {
                line(&mut out, &format!("  + {}", modifier.name));
            } else {
                row(
                    &mut out,
                    &format!("  + {}", modifier.name),
                    &money(modifier.price),
                );
            }
        }
    }
    divider(&mut out);
    let totals = order.saved.ticket.totals;
    row(&mut out, "Subtotal", &money(totals.subtotal));
    if totals.discount.0 > 0 {
        row(
            &mut out,
            "Discount",
            &format!("-{}", money(totals.discount)),
        );
    }
    row(&mut out, "Tax", &money(totals.tax));
    if totals.delivery_fee.0 > 0 {
        row(&mut out, "Delivery", &money(totals.delivery_fee));
    }
    if totals.tip.0 > 0 {
        row(&mut out, "Tip", &money(totals.tip));
    }
    out.extend_from_slice(BOLD_ON);
    row(&mut out, "TOTAL", &money(totals.total));
    out.extend_from_slice(BOLD_OFF);

    match &order.saved.status {
        Status::Paid { payment, .. } => match payment {
            Payment::Cash { received, change } => {
                row(&mut out, "Cash", &money(*received));
                row(&mut out, "Change", &money(*change));
            }
            Payment::Card { .. } => {
                row(&mut out, "Payment", "Card");
            }
        },
        Status::Unpaid => row(&mut out, "Status", "UNPAID"),
        Status::CardPending { .. } => row(&mut out, "Status", "CARD PENDING"),
        Status::Cancelled { .. } => row(&mut out, "Status", "CANCELLED"),
    }

    divider(&mut out);
    out.extend_from_slice(ALIGN_CENTER);
    line(&mut out, "Thank you!");
    out.extend_from_slice(b"\n\n\n");
    out.extend_from_slice(CUT_PARTIAL);
    if open_drawer {
        out.extend_from_slice(&DRAWER_KICK);
    }
    out
}

pub fn order_kitchen_bytes(order: &Order, demo: bool, delta_only: bool) -> Vec<u8> {
    let mut out = Vec::new();
    out.extend_from_slice(INIT);
    out.extend_from_slice(ALIGN_CENTER);
    out.extend_from_slice(BOLD_ON);
    out.extend_from_slice(SIZE_LARGE);
    line(&mut out, &format!("KITCHEN #{}", order.number));
    out.extend_from_slice(SIZE_NORMAL);
    line(&mut out, details_label(&order.saved.ticket.details));
    if delta_only {
        line(&mut out, "** ADD-ON / NEW ITEMS **");
    }
    if demo {
        line(&mut out, "*** DEMO ***");
    }
    out.extend_from_slice(BOLD_OFF);
    out.extend_from_slice(ALIGN_LEFT);
    push_customer_block(&mut out, &order.saved.ticket.details);
    divider(&mut out);

    let mut printed_any = false;
    for item in &order.saved.ticket.lines {
        let qty = if delta_only {
            item.quantity.saturating_sub(item.sent_quantity)
        } else {
            item.quantity
        };
        if qty == 0 {
            continue;
        }
        printed_any = true;
        out.extend_from_slice(BOLD_ON);
        line(&mut out, &format!("{qty}x {}", item.name));
        out.extend_from_slice(BOLD_OFF);
        for modifier in &item.modifiers {
            line(&mut out, &format!("   * {}", modifier.name));
        }
    }
    if !printed_any {
        line(&mut out, "(No new items to send)");
    }

    divider(&mut out);
    out.extend_from_slice(b"\n\n\n");
    out.extend_from_slice(CUT_PARTIAL);
    out
}

pub fn sales_report_bytes(report: &SalesReport, label: &str, demo: bool) -> Vec<u8> {
    let mut out = Vec::new();
    out.extend_from_slice(INIT);
    out.extend_from_slice(ALIGN_CENTER);
    out.extend_from_slice(BOLD_ON);
    out.extend_from_slice(SIZE_LARGE);
    line(&mut out, "BATCH REPORT");
    out.extend_from_slice(SIZE_NORMAL);
    out.extend_from_slice(BOLD_OFF);
    line(&mut out, label);
    if demo {
        line(&mut out, "*** DEMO DATA ***");
    }
    out.extend_from_slice(ALIGN_LEFT);
    divider(&mut out);
    row(&mut out, "Paid Orders", &report.paid_count.to_string());
    row(&mut out, "Subtotal", &money(report.subtotal));
    row(
        &mut out,
        "Discounts",
        &format!("-{}", money(report.discounts)),
    );
    row(&mut out, "Tax", &money(report.tax));
    row(&mut out, "Delivery Fees", &money(report.delivery_fees));
    row(&mut out, "Tips", &money(report.tips));
    out.extend_from_slice(BOLD_ON);
    row(&mut out, "GRAND TOTAL", &money(report.grand_total));
    out.extend_from_slice(BOLD_OFF);
    divider(&mut out);
    row(
        &mut out,
        &format!("Cash ({})", report.cash_count),
        &money(report.cash_total),
    );
    row(
        &mut out,
        &format!("Card ({})", report.card_count),
        &money(report.card_total),
    );
    divider(&mut out);
    row(
        &mut out,
        &format!("Walk In ({})", report.walk_in.count),
        &money(report.walk_in.total),
    );
    row(
        &mut out,
        &format!("Pick Up ({})", report.phone_pickup.count),
        &money(report.phone_pickup.total),
    );
    row(
        &mut out,
        &format!("Delivery ({})", report.delivery.count),
        &money(report.delivery.total),
    );
    row(
        &mut out,
        &format!("Dine In ({})", report.dine_in.count),
        &money(report.dine_in.total),
    );
    divider(&mut out);
    row(
        &mut out,
        &format!("Unpaid ({})", report.unpaid_count),
        &money(report.unpaid_total),
    );
    row(
        &mut out,
        &format!("Void ({})", report.void_count),
        &money(report.void_total),
    );
    out.extend_from_slice(b"\n\n\n");
    out.extend_from_slice(CUT_PARTIAL);
    out
}

pub fn send_raw(target: &str, bytes: &[u8]) -> Result<(), String> {
    let trimmed = target.trim();
    if trimmed.is_empty() {
        return Err("No printer configured.".to_string());
    }
    if trimmed.chars().any(char::is_control) {
        return Err("Invalid printer target.".to_string());
    }
    if let Some(addr) = parse_tcp_target(trimmed) {
        return send_tcp(addr, bytes);
    }
    send_os_queue(trimmed, bytes)
}

pub fn list_system_printers() -> Vec<String> {
    #[cfg(unix)]
    {
        let Ok(output) = Command::new("lpstat").arg("-a").output() else {
            return Vec::new();
        };
        if !output.status.success() {
            return Vec::new();
        }
        String::from_utf8_lossy(&output.stdout)
            .lines()
            .filter_map(|line| line.split_whitespace().next())
            .filter(|name| !name.is_empty())
            .map(ToOwned::to_owned)
            .collect()
    }
    #[cfg(windows)]
    {
        let Ok(output) = Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                "Get-Printer | Select-Object -ExpandProperty Name",
            ])
            .output()
        else {
            return Vec::new();
        };
        if !output.status.success() {
            return Vec::new();
        }
        String::from_utf8_lossy(&output.stdout)
            .lines()
            .map(str::trim)
            .filter(|name| !name.is_empty())
            .map(ToOwned::to_owned)
            .collect()
    }
}

fn parse_tcp_target(target: &str) -> Option<&str> {
    if let Some(rest) = target.strip_prefix("tcp://") {
        let addr = rest.trim();
        return (!addr.is_empty()).then_some(addr);
    }
    let (host, port) = target.rsplit_once(':')?;
    if !host.is_empty() && port.parse::<u16>().is_ok() {
        Some(target)
    } else {
        None
    }
}

fn send_tcp(addr_str: &str, bytes: &[u8]) -> Result<(), String> {
    let addr = addr_str
        .to_socket_addrs()
        .map_err(|_| format!("Could not resolve printer address: {addr_str}"))?
        .next()
        .ok_or_else(|| format!("Could not resolve printer address: {addr_str}"))?;
    let mut stream = TcpStream::connect_timeout(&addr, IO_TIMEOUT)
        .map_err(|error| format!("Could not connect to printer {addr_str}: {error}"))?;
    let _ = stream.set_write_timeout(Some(IO_TIMEOUT));
    stream
        .write_all(bytes)
        .map_err(|error| format!("Failed writing to printer {addr_str}: {error}"))?;
    stream
        .flush()
        .map_err(|error| format!("Failed flushing printer {addr_str}: {error}"))
}

#[cfg(unix)]
fn send_os_queue(printer: &str, bytes: &[u8]) -> Result<(), String> {
    let mut child = Command::new("lp")
        .args(["-d", printer, "-o", "raw"])
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("Could not start lp for printer '{printer}': {error}"))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(bytes)
            .map_err(|error| format!("Failed sending job to printer '{printer}': {error}"))?;
    }
    let output = child
        .wait_with_output()
        .map_err(|error| format!("Failed waiting for lp on '{printer}': {error}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let msg = stderr.trim();
        return Err(if msg.is_empty() {
            format!("Printer '{printer}' rejected the print job.")
        } else {
            format!("Printer '{printer}' error: {msg}")
        });
    }
    Ok(())
}

#[cfg(windows)]
fn send_os_queue(printer: &str, bytes: &[u8]) -> Result<(), String> {
    let temp = std::env::temp_dir().join(format!(
        "golden-dragon-{}-{}.bin",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
    ));
    std::fs::write(&temp, bytes)
        .map_err(|error| format!("Could not write temporary print file: {error}"))?;
    let script = r#"
param([string]$PrinterName, [string]$FilePath)
$code = @"
using System;
using System.IO;
using System.Runtime.InteropServices;
public class RawPrinterHelper {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Ansi)]
  public class DOCINFOA {
    [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPStr)] public string pDataType;
  }
  [DllImport("winspool.Drv", EntryPoint="OpenPrinterA", SetLastError=true, CharSet=CharSet.Ansi)]
  public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);
  [DllImport("winspool.Drv", EntryPoint="ClosePrinter", SetLastError=true)]
  public static extern bool ClosePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint="StartDocPrinterA", SetLastError=true, CharSet=CharSet.Ansi)]
  public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);
  [DllImport("winspool.Drv", EntryPoint="EndDocPrinter", SetLastError=true)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint="StartPagePrinter", SetLastError=true)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint="EndPagePrinter", SetLastError=true)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint="WritePrinter", SetLastError=true)]
  public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);
  public static bool SendFile(string printer, string file) {
    byte[] bytes = File.ReadAllBytes(file);
    IntPtr hPrinter;
    if (!OpenPrinter(printer, out hPrinter, IntPtr.Zero)) return false;
    var di = new DOCINFOA { pDocName = "Golden Dragon POS", pDataType = "RAW" };
    bool ok = false;
    if (StartDocPrinter(hPrinter, 1, di) && StartPagePrinter(hPrinter)) {
      IntPtr pUnmanaged = Marshal.AllocCoTaskMem(bytes.Length);
      Marshal.Copy(bytes, 0, pUnmanaged, bytes.Length);
      int written;
      ok = WritePrinter(hPrinter, pUnmanaged, bytes.Length, out written);
      Marshal.FreeCoTaskMem(pUnmanaged);
      EndPagePrinter(hPrinter);
      EndDocPrinter(hPrinter);
    }
    ClosePrinter(hPrinter);
    return ok;
  }
}
"@
Add-Type -TypeDefinition $code -Language CSharp
if (-not [RawPrinterHelper]::SendFile($PrinterName, $FilePath)) { exit 1 }
"#;
    let status = Command::new("powershell")
        .args([
            "-NoProfile",
            "-Command",
            script,
            "-PrinterName",
            printer,
            "-FilePath",
            &temp.to_string_lossy(),
        ])
        .status();
    let _ = std::fs::remove_file(&temp);
    match status {
        Ok(s) if s.success() => Ok(()),
        Ok(_) => Err(format!("Printer '{printer}' rejected the raw print job.")),
        Err(error) => Err(format!("Could not print to '{printer}': {error}")),
    }
}

fn details_label(details: &OrderDetails) -> &'static str {
    match details {
        OrderDetails::WalkIn => "WALK IN",
        OrderDetails::PhonePickup { .. } => "PICK UP",
        OrderDetails::Delivery { .. } => "DELIVERY",
        OrderDetails::DineIn { .. } => "DINE IN",
    }
}

fn push_customer_block(out: &mut Vec<u8>, details: &OrderDetails) {
    match details {
        OrderDetails::WalkIn => {}
        OrderDetails::PhonePickup {
            name, phone, note, ..
        } => {
            if !name.trim().is_empty() {
                line(out, &format!("Name: {}", name.trim()));
            }
            if !phone.trim().is_empty() {
                line(out, &format!("Phone: {}", phone.trim()));
            }
            if !note.trim().is_empty() {
                line(out, &format!("Note: {}", note.trim()));
            }
        }
        OrderDetails::Delivery {
            name,
            phone,
            address,
            note,
            driver,
            ..
        } => {
            if !name.trim().is_empty() {
                line(out, &format!("Name: {}", name.trim()));
            }
            if !phone.trim().is_empty() {
                line(out, &format!("Phone: {}", phone.trim()));
            }
            let street = format!("{} {}", address.number.trim(), address.street.trim())
                .trim()
                .to_string();
            if !street.is_empty() {
                let full = if address.apt.trim().is_empty() {
                    street
                } else {
                    format!("{street} Apt {}", address.apt.trim())
                };
                line(out, &full);
            }
            let city_zip = format!("{} {}", address.city.trim(), address.zip.trim())
                .trim()
                .to_string();
            if !city_zip.is_empty() {
                line(out, &city_zip);
            }
            if let Some(d) = driver
                && !d.trim().is_empty()
            {
                line(out, &format!("Driver: {}", d.trim()));
            }
            if !note.trim().is_empty() {
                line(out, &format!("Note: {}", note.trim()));
            }
        }
        OrderDetails::DineIn { table, guests } => {
            line(out, &format!("Table: {table} ({guests} guests)"));
        }
    }
}

fn money(cents: Cents) -> String {
    let sign = if cents.0 < 0 { "-" } else { "" };
    let abs = cents.0.unsigned_abs();
    format!("{sign}${}.{:02}", abs / 100, abs % 100)
}

fn line(out: &mut Vec<u8>, text: &str) {
    out.extend_from_slice(ascii_sanitize(text).as_bytes());
    out.push(b'\n');
}

fn divider(out: &mut Vec<u8>) {
    out.extend_from_slice(b"--------------------------------\n");
}

fn row(out: &mut Vec<u8>, left: &str, right: &str) {
    let l = ascii_sanitize(left);
    let r = ascii_sanitize(right);
    if l.len() + r.len() + 1 <= LINE_WIDTH {
        let gap = LINE_WIDTH - l.len() - r.len();
        out.extend_from_slice(l.as_bytes());
        out.resize(out.len() + gap, b' ');
        out.extend_from_slice(r.as_bytes());
        out.push(b'\n');
    } else {
        out.extend_from_slice(l.as_bytes());
        out.push(b'\n');
        let pad = LINE_WIDTH.saturating_sub(r.len());
        out.resize(out.len() + pad, b' ');
        out.extend_from_slice(r.as_bytes());
        out.push(b'\n');
    }
}

fn ascii_sanitize(text: &str) -> String {
    text.chars()
        .map(|c| {
            if c.is_ascii() && !c.is_ascii_control() {
                c
            } else {
                '?'
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use golden_dragon_core::{Action, ChannelSummary, DraftEdit, Register};

    fn sample_order() -> Order {
        let mut register = Register::open(":memory:", true).expect("open memory register");
        let view = register.view().expect("view");
        let item = view
            .catalog
            .items
            .iter()
            .find(|i| !i.sold_out && i.groups.is_empty())
            .expect("simple item");
        let item_id = item.id;
        let second_item = view
            .catalog
            .items
            .iter()
            .find(|i| !i.sold_out && i.groups.is_empty() && i.id != item_id)
            .expect("second simple item");
        let second_id = second_item.id;
        let draft_id = view.draft.id;
        register
            .apply(Action::EditDraft {
                id: draft_id,
                edit: DraftEdit::DineIn {
                    table: "T4".into(),
                    guests: 3,
                },
            })
            .expect("set dine in");
        register
            .apply(Action::EditDraft {
                id: draft_id,
                edit: DraftEdit::Add {
                    item_id,
                    options: vec![],
                },
            })
            .expect("add item 1");
        register
            .apply(Action::EditDraft {
                id: draft_id,
                edit: DraftEdit::Add {
                    item_id: second_id,
                    options: vec![],
                },
            })
            .expect("add item 2");
        let saved = register
            .apply(Action::SaveOrder { id: draft_id })
            .expect("save order")
            .order
            .expect("order returned");
        let line1_id = saved.saved.ticket.lines[0].id;
        register
            .apply(Action::MarkSent { id: saved.id })
            .expect("mark sent");
        let updated = register
            .apply(Action::EditOrder {
                id: saved.id,
                edit: DraftEdit::Increase { line_id: line1_id },
            })
            .expect("increase line 1")
            .order
            .expect("updated order");
        updated
    }

    #[test]
    fn drawer_kick_matches_esc_p_pulse() {
        assert_eq!(drawer_kick_bytes(), vec![0x1B, 0x70, 0x00, 0x19, 0xFA]);
    }

    #[test]
    fn receipt_and_kitchen_encode_order_and_delta() {
        let order = sample_order();
        let first_name = &order.saved.ticket.lines[0].name;
        let second_name = &order.saved.ticket.lines[1].name;

        let receipt = order_receipt_bytes(&order, true, true);
        let receipt_text = String::from_utf8_lossy(&receipt);
        assert!(receipt_text.contains(&format!("Order #{}", order.number)));
        assert!(receipt_text.contains(&format!("2x {first_name}")));
        assert!(receipt_text.contains("TOTAL"));
        assert!(receipt.ends_with(&DRAWER_KICK));

        let delta = order_kitchen_bytes(&order, false, true);
        let delta_text = String::from_utf8_lossy(&delta);
        assert!(delta_text.contains(&format!("1x {first_name}")));
        assert!(!delta_text.contains(second_name));

        let full = order_kitchen_bytes(&order, false, false);
        let full_text = String::from_utf8_lossy(&full);
        assert!(full_text.contains(&format!("2x {first_name}")));
        assert!(full_text.contains(&format!("1x {second_name}")));
    }

    #[test]
    fn report_and_test_slip_encode_totals() {
        let report = SalesReport {
            paid_count: 3,
            subtotal: Cents(3000),
            discounts: Cents(100),
            tax: Cents(232),
            delivery_fees: Cents(350),
            tips: Cents(400),
            grand_total: Cents(3882),
            cash_count: 2,
            cash_total: Cents(2000),
            card_count: 1,
            card_total: Cents(1882),
            walk_in: ChannelSummary {
                count: 2,
                total: Cents(2000),
            },
            phone_pickup: ChannelSummary::default(),
            delivery: ChannelSummary {
                count: 1,
                total: Cents(1882),
            },
            dine_in: ChannelSummary::default(),
            unpaid_count: 1,
            unpaid_total: Cents(995),
            void_count: 0,
            void_total: Cents(0),
        };
        let bytes = sales_report_bytes(&report, "Today", true);
        let text = String::from_utf8_lossy(&bytes);
        assert!(text.contains("BATCH REPORT"));
        assert!(text.contains("$38.82"));
        assert!(text.contains("Delivery (1)"));

        let slip = test_slip_bytes("192.168.1.50:9100");
        assert!(String::from_utf8_lossy(&slip).contains("192.168.1.50:9100"));
    }
}
