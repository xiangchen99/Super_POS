import { CN, US } from 'country-flag-icons/react/3x2'
import { FaGift, FaMoneyBillWave, FaPowerOff, FaUtensils } from 'react-icons/fa6'
import {
  FcClock,
  FcConferenceCall,
  FcEditImage,
  FcFinePrint,
  FcHeatMap,
  FcKey,
  FcManager,
  FcPhone,
  FcPrint,
  FcSafe,
  FcSearch,
  FcServices,
  FcShipped,
  FcSupport,
  FcTodoList
} from 'react-icons/fc'
import { FaPersonWalking } from 'react-icons/fa6'

export const DineInIcon = () => <FaUtensils className="w-10 h-10 text-slate-100 drop-shadow" aria-hidden="true" />
export const WalkInIcon = () => <FaPersonWalking className="w-10 h-10 text-sky-200 drop-shadow" aria-hidden="true" />
export const DeliveryIcon = () => <FcShipped className="w-11 h-11 drop-shadow" aria-hidden="true" />
export const SearchIcon = () => <FcSearch className="w-10 h-10 drop-shadow" aria-hidden="true" />
export const ChangeOrderIcon = () => <FcEditImage className="w-10 h-10 drop-shadow" aria-hidden="true" />
export const CashBillIcon = ({ wide }: { wide?: boolean }) => (
  <FaMoneyBillWave
    className={wide ? 'w-12 h-8 text-emerald-100 drop-shadow' : 'w-11 h-8 text-emerald-100 drop-shadow'}
    aria-hidden="true"
  />
)
export const ClockIcon = () => <FcClock className="w-8 h-8 shrink-0" aria-hidden="true" />
export const ManagerIcon = () => <FcConferenceCall className="w-8 h-8 shrink-0" aria-hidden="true" />
export const GiftIcon = () => <FaGift className="w-7 h-7 text-amber-300 drop-shadow shrink-0" aria-hidden="true" />
export const ExitIcon = () => <FaPowerOff className="w-7 h-7 text-red-300 drop-shadow shrink-0" aria-hidden="true" />
export const DrawerIcon = () => <FcSafe className="w-8 h-8 shrink-0" aria-hidden="true" />
export const ReportsIcon = () => <FcFinePrint className="w-8 h-8 shrink-0" aria-hidden="true" />
export const ToolsIcon = () => <FcSupport className="w-8 h-8 shrink-0" aria-hidden="true" />
export const DriverIcon = () => <FcManager className="w-8 h-8 shrink-0" aria-hidden="true" />
export const MapIcon = () => <FcHeatMap className="w-8 h-8 shrink-0" aria-hidden="true" />
export const PhoneIcon = () => <FcPhone className="w-8 h-8 shrink-0" aria-hidden="true" />
export const KeyIcon = () => <FcKey className="w-8 h-8 shrink-0" aria-hidden="true" />
export const PrinterIcon = () => <FcPrint className="w-9 h-9" aria-hidden="true" />
export const SaveFloppyIcon = () => <FcTodoList className="w-6 h-6" aria-hidden="true" />
export const SettingsIcon = () => <FcServices className="w-6 h-6" aria-hidden="true" />

export function FlagsIcon({ compact }: { compact?: boolean }) {
  return (
    <span className={compact ? 'relative inline-flex w-9 h-6 shrink-0' : 'relative inline-flex w-11 h-7 shrink-0'} aria-hidden="true">
      <US className="absolute top-0 left-0 w-6 h-4 rounded-[1px] shadow-sm border border-black/30" />
      <CN className="absolute bottom-0 right-0 w-6 h-4 rounded-[1px] shadow-sm border border-black/30" />
    </span>
  )
}
