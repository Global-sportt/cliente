import {
  CalendarDays,
  CircleDollarSign,
  Copy,
  Download,
  Eye,
  Info,
  Megaphone,
  Pencil,
  Percent,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  Ticket,
  Trash2,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';

type GlyphProps = { size?: number };

function glyph(Icon: LucideIcon) {
  return function Glyph({ size = 18 }: GlyphProps) {
    return (
      <Icon
        size={size}
        strokeWidth={1.8}
        aria-hidden="true"
        focusable="false"
      />
    );
  };
}

export const MegaphoneGlyph = glyph(Megaphone);
export const TagGlyph = glyph(Tag);
export const TicketGlyph = glyph(Ticket);
export const EyeGlyph = glyph(Eye);
export const PencilGlyph = glyph(Pencil);
export const PowerGlyph = glyph(Power);
export const ShieldGlyph = glyph(ShieldCheck);
export const UsersGlyph = glyph(Users);
export const UserGlyph = glyph(User);
export const CalendarGlyph = glyph(CalendarDays);
export const CopyGlyph = glyph(Copy);
export const CloseGlyph = glyph(X);
export const PercentGlyph = glyph(Percent);
export const MoneyGlyph = glyph(CircleDollarSign);
export const SparkGlyph = glyph(Sparkles);
export const InfoGlyph = glyph(Info);
export const RefreshGlyph = glyph(RefreshCw);
export const PlusGlyph = glyph(Plus);
export const DownloadGlyph = glyph(Download);
export const TrashGlyph = glyph(Trash2);
