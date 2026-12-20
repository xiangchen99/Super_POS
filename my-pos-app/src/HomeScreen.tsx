import {
  CashBillIcon,
  ChangeOrderIcon,
  ClockIcon,
  DeliveryIcon,
  DineInIcon,
  DrawerIcon,
  DriverIcon,
  ExitIcon,
  FlagsIcon,
  GiftIcon,
  KeyIcon,
  ManagerIcon,
  MapIcon,
  PhoneIcon,
  ReportsIcon,
  SearchIcon,
  ToolsIcon,
  WalkInIcon
} from './Icons'
import { STRINGS } from './i18n'
import type { Lang } from './i18n'

interface HomeScreenProps {
  lang: Lang
  demo: boolean
  busy: boolean
  unpaidCount: number
  hasDraft: boolean
  toggleLang: () => void
  onDineIn: () => void
  onWalkIn: () => void
  onDelivery: () => void
  onTel: () => void
  onDrivers: () => void
  onSearch: () => void
  onChangeOrder: () => void
  onPayment: () => void
  onReports: () => void
  onDataManager: () => void
  onOpenDrawer: () => void
  onClear: () => void
  onNotice: (message: string) => void
}

export default function HomeScreen({
  lang,
  demo,
  busy,
  unpaidCount,
  hasDraft,
  toggleLang,
  onDineIn,
  onWalkIn,
  onDelivery,
  onTel,
  onDrivers,
  onSearch,
  onChangeOrder,
  onPayment,
  onReports,
  onDataManager,
  onOpenDrawer,
  onClear,
  onNotice
}: HomeScreenProps) {
  const t = STRINGS[lang].home
  const notAvailable = (label: string) => onNotice(STRINGS[lang].notAvailable(label))

  return (
    <main className="home-screen">
      <div className="home-calligraphy" aria-hidden="true">
        <span className="home-kanji">餐</span>
        <span className="home-seal home-seal-1">金龙餐厅</span>
        <span className="home-seal home-seal-2">欢迎光临</span>
      </div>

      {demo && <span className="home-demo-badge">{STRINGS[lang].demoBadge}</span>}

      <div className="home-grid-shell">
        <div className="home-col-left">
          <button type="button" className="green-tile side-tile" disabled={busy} onClick={() => notAvailable(t.worktime)}>
            <span>{t.worktime}</span>
            <ClockIcon />
          </button>
          <button type="button" className="green-tile side-tile" disabled={busy} onClick={onDataManager}>
            <span>{t.managerRoom}</span>
            <ManagerIcon />
          </button>
          <button type="button" className="green-tile side-tile" disabled={busy} onClick={() => notAvailable(t.giftCard)}>
            <span>{t.giftCard}</span>
            <GiftIcon />
          </button>
          <button type="button" className="green-tile side-tile home-exit-tile" disabled={busy} onClick={() => onNotice(t.exitNotice)}>
            <span className="home-exit-label">{t.exit}</span>
            <ExitIcon />
          </button>
        </div>

        <div className="home-center">
          <div className="home-main-grid">
            <button type="button" className="green-tile main-tile" disabled={busy} onClick={onDineIn}>
              <span>{t.dineIn}</span>
              <DineInIcon />
            </button>
            <button type="button" className="green-tile main-tile" disabled={busy} onClick={onWalkIn}>
              <span>{t.walkIn}</span>
              <WalkInIcon />
            </button>
            <button type="button" className="green-tile main-tile" disabled={busy} onClick={onDelivery}>
              <span>{t.delivery}</span>
              <DeliveryIcon />
            </button>
            <button type="button" className="green-tile main-tile" disabled={busy} onClick={onSearch}>
              <span>{t.searchOrder}</span>
              <SearchIcon />
            </button>
            <button type="button" className="green-tile main-tile" disabled={busy} onClick={onChangeOrder}>
              <span>{t.changeOrder}</span>
              <ChangeOrderIcon />
            </button>
            <button type="button" className="green-tile main-tile" disabled={busy} onClick={onPayment}>
              {unpaidCount > 0 && <span className="tile-badge">{unpaidCount}</span>}
              <span>{t.payment}</span>
              <CashBillIcon />
            </button>
          </div>

          <div className="home-bottom-row">
            <button type="button" className="green-tile bottom-tile" disabled={busy} onClick={toggleLang}>
              <span>{t.langSwitch}</span>
              <FlagsIcon />
            </button>
            <button type="button" className="green-tile bottom-tile" disabled={busy} onClick={onOpenDrawer}>
              <span>{t.open}</span>
              <DrawerIcon />
            </button>
            <button type="button" className="green-tile bottom-tile" disabled={busy} onClick={onReports}>
              <span>{t.reports}</span>
              <ReportsIcon />
            </button>
            <button type="button" className="green-tile bottom-tile" disabled={busy} onClick={onDataManager}>
              <span>{t.dataManager}</span>
              <ToolsIcon />
            </button>
          </div>
        </div>

        <div className="home-col-right">
          <button type="button" className="green-tile side-tile" disabled={busy} onClick={onDrivers}>
            <span>{t.assignDriver}</span>
            <DriverIcon />
          </button>
          <button type="button" className="green-tile side-tile" disabled={busy} onClick={onDrivers}>
            <span>{t.map}</span>
            <MapIcon />
          </button>
          <button type="button" className="green-tile side-tile" disabled={busy} onClick={onTel}>
            <span>{t.tel}</span>
            <PhoneIcon />
          </button>
          <button
            type="button"
            className="green-tile side-tile home-clear-tile"
            disabled={busy}
            onClick={() => (hasDraft ? onClear() : onNotice(t.nothingToClear))}
          >
            <span className="home-clear-label">{t.clear}</span>
            <KeyIcon />
          </button>
        </div>
      </div>
    </main>
  )
}
