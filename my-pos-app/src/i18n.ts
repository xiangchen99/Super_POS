export type Lang = 'en' | 'zh'

const LANG_KEY = 'golden-dragon-lang'

export function loadLang(): Lang {
  try {
    return window.localStorage.getItem(LANG_KEY) === 'zh' ? 'zh' : 'en'
  } catch {
    return 'en'
  }
}

export function saveLang(lang: Lang): void {
  try {
    window.localStorage.setItem(LANG_KEY, lang)
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

export function localizedName(item: { name: string; nameZh?: string }, lang: Lang): string {
  const zh = item.nameZh?.trim()
  return lang === 'zh' && zh ? zh : item.name
}

export interface Strings {
  brand: string
  demoBadge: string
  openingRegister: string
  retry: string
  notAvailable: (feature: string) => string
  close: string
  cancel: string
  confirm: string
  keep: string
  save: string
  print: string
  done: string
  clear: string
  prev: string
  next: string
  first: string
  last: string
  ok: string
  yes: string
  no: string
  home: {
    dineIn: string
    walkIn: string
    delivery: string
    searchOrder: string
    changeOrder: string
    payment: string
    worktime: string
    managerRoom: string
    giftCard: string
    exit: string
    langSwitch: string
    open: string
    reports: string
    dataManager: string
    assignDriver: string
    map: string
    tel: string
    clear: string
    exitNotice: string
    nothingToClear: string
  }
  checkout: {
    walkIn: string
    pickUp: string
    itemCount: string
    subTotal: string
    tax: string
    total: string
    orderType: string
    langToggle: string
    soldOut: string
    emptyTicket: string
    condiment: string
    specialCondiment: string
    specialDish: string
    off10: string
    off20: string
    modifyPrice: string
    functionBtn: string
    newOrder: string
    sendPart: string
    saveClose: string
    searchOrder: string
    save: string
    print: string
    sendOrder: string
    payment: string
    draftSaved: string
    setTaxFirst: string
    emptyMenu: string
    openMenu: string
    pickupSaved: (num: number) => string
    noTicketToPrint: string
    noSelection: string
  }
  fn: {
    title: string
    combineTickets: string
    modifyPrice: string
    changeServer: string
    splitTicket: string
    free: string
    tip: string
    transferDish: string
    gratuity: string
    coupon: string
    discount: string
    deliveryCharge: string
    changeGuests: string
    detailInfo: string
    customerInfo: string
    time: string
    specialDish: string
    sendPart: string
    close: string
  }
  condiments: {
    with: string
    add: string
    no: string
    less: string
    more: string
    only: string
    switchOpt: string
    split: string
    meatVeg: string
    riceLoMein: string
    specialCondiment: string
    modifyPrice: string
    addToTicket: string
    required: string
    optional: string
    noSelection: string
    close: string
  }
  customer: {
    tel: string
    orderType: string
    delivery: string
    pickUp: string
    otherAddress: string
    number: string
    city: string
    street: string
    zipCode: string
    apt: string
    name: string
    creditCard: string
    note: string
    deliveryFee: string
    promised: string
    map: string
    viewDetail: string
    orderId: string
    ticketId: string
    total: string
    edit: string
    save: string
    order: string
    close: string
    upperCase: string
    lowerCase: string
    space: string
    backspace: string
    clear: string
    enter: string
    recentCustomers: string
    matchingOrders: string
    savedNotice: string
    enterNamePhone: string
  }
  search: {
    dineIn: string
    walkIn: string
    pickUp: string
    delivery: string
    all: string
    unpaid: string
    paid: string
    void: string
    selectTime: string
    searchByOrderId: string
    ok: string
    close: string
    notSendOrder: string
    waitingOrder: string
    cash: string
    cards: string
    online: string
    other: string
    batchPayment: string
    onlineOrder: string
    totalLabel: string
    timeLabel: string
    serverLabel: string
    serverValue: string
    nameLabel: string
    totalCount: (count: number) => string
    loading: string
    noOrders: string
    orderNotFound: (num: string) => string
    payModeBanner: string
    modifyModeBanner: string
    emptyOrderPay: string
    orderSavedNotice: (num: number) => string
    itemCountShort: (count: number) => string
  }
  detail: {
    deleteOrder: string
    changeOrder: string
    payment: string
    unpaid: string
    tip: string
    map: string
    print: string
    printKitchen: string
    reOrder: string
    close: string
    storeName: string
    serverLine: string
    subTotal: string
    tax: string
    total: string
    ticketId: string
    thankYou: string
    cashPaid: string
    cardPaid: string
    change: string
    cancelled: string
    cardPending: string
    unpaidBadge: string
    kitchenTitle: string
    demoStamp: string
    dueLabel: string
  }
  payment: {
    takePayment: string
    paymentFor: (num: number) => string
    amountDue: string
    cashReceived: string
    exactCash: string
    changeDue: string
    recordCash: string
    startCard: string
    cardUnavailable: string
    cardTitle: (num: number) => string
    cardRecoveryTitle: (num: number) => string
    cardTotal: string
    cardPrompt: string
    cardRecoveryPrompt: string
    noCharge: string
    recordApproval: string
    paidTitle: (num: number) => string
    cardRecorded: string
    printKitchen: string
    printReceipt: string
    done: string
    clear: string
    backspace: string
    close: string
    pendingBanner: (num: number) => string
    checkPayment: string
  }
  menu: {
    title: string
    unsaved: string
    discard: string
    save: string
    close: string
    categories: string
    categoryEn: string
    categoryZh: string
    addCategory: string
    removeCategory: string
    taxRate: string
    taxHint: string
    items: string
    addItem: string
    filterCategory: string
    allCategories: string
    untitledCategory: string
    newItem: string
    soldOut: string
    emptyItems: string
    editItem: string
    selectItemHint: string
    itemNameEn: string
    itemNameZh: string
    category: string
    price: string
    taxable: string
    modifiers: string
    groupNameEn: string
    groupNameZh: string
    requireOne: string
    optionNameEn: string
    optionNameZh: string
    addPrice: string
    addOption: string
    removeGroup: string
    addGroup: string
    groupFallback: (index: number) => string
    backupTitle: string
    backupHint: string
    saveBackup: string
    savedNotice: string
    backupSavedNotice: string
  }
  updates: {
    title: string
    versionLabel: (version: string) => string
    check: string
    checking: string
    installAndRestart: string
    upToDate: string
    available: (version: string) => string
    blockedPendingCard: string
    backingUp: string
    downloading: (percent: number | null) => string
    installing: string
    notConfigured: string
  }
  dialogs: {
    clearTitle: string
    clearBody: string
    keepTicket: string
    clearTicket: string
    cancelTitle: (num: number) => string
    cancelBodyPickup: string
    cancelBodyWalkIn: string
    keepOrder: string
    cancelOrder: string
    cancelledNotice: (num: number) => string
  }
  phase1: {
    specialDishTitle: string
    specialCondimentTitle: string
    modifyPriceTitle: string
    discountTitle: string
    tipTitle: string
    percentMode: string
    amountMode: string
    clearDiscount: string
    clearTip: string
    discountLabel: string
    tipLabel: string
    taxable: string
    apply: string
    freeBtn: string
    itemNameEn: string
    itemNameZh: string
    condimentNote: string
    newPrice: string
    unitPrice: string
    upchargePrice: string
    upchargeActive: (val: string) => string
    unpaidTitle: (num: number) => string
    unpaidBody: string
    confirmUnpaid: string
    reorderedNotice: (num: number) => string
    reopenedUnpaidNotice: (num: number) => string
    noNewItems: string
    sentPartNotice: (num: number) => string
    addedCondiment: (name: string) => string
    enterName: string
    enterValidPrice: string
    sentBadge: string
    newItemsTitle: string
    saveFirstForDetail: string
  }
  phase2: {
    deliveryFeeLabel: string
    deliveryFeeTitle: string
    guestsTitle: string
    guestsLabel: (count: number) => string
    tableLabel: (table: string) => string
    dineInTitle: string
    selectGuests: string
    openTable: string
    tableVacant: string
    driverTitle: string
    unassigned: string
    allDeliveries: string
    customDriver: string
    assign: string
    clearDriver: string
    noDeliveries: string
    driverSummary: string
    driverAssignedNotice: (num: number, driver: string) => string
    noAddressForMap: string
    addressSwitched: (index: number, total: number) => string
    noOtherAddress: string
    customerSaved: string
    onlyDeliveryFee: string
    onlyDineInGuests: string
  }
  phase3: {
    reportsTitle: string
    today: string
    yesterday: string
    from: string
    to: string
    refresh: string
    printReport: string
    paidOrders: string
    grandTotal: string
    cashSales: string
    cardSales: string
    openUnpaid: string
    voidOrders: string
    byChannel: string
    batchReportTitle: string
    allDates: string
    payCash: string
    payCard: string
    selectedCount: (count: number) => string
    batchPaidNotice: (count: number) => string
    combineTitle: (num: number) => string
    combineHint: string
    noOtherOpenOrders: string
    combinedNotice: (num: number) => string
    splitTitle: (num: number) => string
    transferTitle: (num: number) => string
    selectItems: string
    selectTarget: string
    splitAction: string
    transferAction: string
    splitCreatedNotice: (num: number) => string
    transferredNotice: (num: number) => string
    saveFirstForOp: string
  }
  phase4: {
    printersTitle: string
    receiptPrinter: string
    kitchenPrinter: string
    printerPlaceholder: string
    autoOpenDrawer: string
    detectPrinters: string
    detectedPrinters: string
    noPrintersDetected: string
    testPrint: string
    openDrawer: string
    savePrintersHint: string
    drawerOpenedNotice: string
    testPrintSentNotice: (target: string) => string
    escposSentNotice: (kind: string) => string
    enterPrinterFirst: string
  }
}

export const STRINGS: Record<Lang, Strings> = {
  en: {
    brand: 'Golden Dragon',
    demoBadge: 'Demo',
    openingRegister: 'Opening the register…',
    retry: 'Retry',
    notAvailable: (feature) => `${feature} is not available in this version yet.`,
    close: 'Close',
    cancel: 'Cancel',
    confirm: 'Confirm',
    keep: 'Keep',
    save: 'Save',
    print: 'Print',
    done: 'Done',
    clear: 'Clear',
    prev: 'Prev',
    next: 'Next',
    first: 'First',
    last: 'Last',
    ok: 'OK',
    yes: 'Yes',
    no: 'No',
    home: {
      dineIn: 'Dine In',
      walkIn: 'Walk In',
      delivery: 'Delivery',
      searchOrder: 'Search Order',
      changeOrder: 'Change Order',
      payment: 'Payment',
      worktime: 'Worktime',
      managerRoom: 'Manager Room',
      giftCard: 'GiftCard',
      exit: 'Exit',
      langSwitch: '中文/En',
      open: 'Open',
      reports: 'Reports',
      dataManager: 'Data Manager',
      assignDriver: 'Assign Driver',
      map: 'Map',
      tel: 'Tel',
      clear: 'Clear',
      exitNotice: 'Close the register window to exit.',
      nothingToClear: 'No active ticket to clear.'
    },
    checkout: {
      walkIn: 'Walk In',
      pickUp: 'Pick Up',
      itemCount: 'Item#',
      subTotal: 'Sub Total',
      tax: 'Tax',
      total: 'Total',
      orderType: 'Order Type',
      langToggle: 'EN/中文',
      soldOut: 'Sold out',
      emptyTicket: 'Select an item to start',
      condiment: 'Condiment',
      specialCondiment: 'Special Condiment',
      specialDish: 'Special Dish',
      off10: '10% OFF',
      off20: '20% OFF',
      modifyPrice: 'Modify Price',
      functionBtn: 'Function',
      newOrder: 'New Order',
      sendPart: 'Send Part',
      saveClose: 'Save/Close',
      searchOrder: 'Search Order',
      save: 'Save',
      print: 'Print',
      sendOrder: 'Send Order',
      payment: 'Payment',
      draftSaved: 'Ticket draft saved.',
      setTaxFirst: 'Set the store tax rate in Data Manager before taking orders.',
      emptyMenu: 'No menu items yet.',
      openMenu: 'Data Manager',
      pickupSaved: (num) => `Pickup #${num} sent to kitchen.`,
      noTicketToPrint: 'No saved ticket to print yet.',
      noSelection: 'Select an item line first.'
    },
    fn: {
      title: 'Edit',
      combineTickets: 'Combine Tickets',
      modifyPrice: 'Modify Price',
      changeServer: 'Change Server',
      splitTicket: 'Split Ticket',
      free: 'Free',
      tip: 'Tip',
      transferDish: 'Transfer Dish',
      gratuity: 'Gratuity',
      coupon: 'Coupon',
      discount: 'Discount',
      deliveryCharge: 'Delivery Charge',
      changeGuests: 'Change Number of Guests',
      detailInfo: 'Detail Info',
      customerInfo: "Customer's Info",
      time: 'Time',
      specialDish: 'Special Dish',
      sendPart: 'Send Part',
      close: 'Close'
    },
    condiments: {
      with: 'With',
      add: 'Add',
      no: 'NO',
      less: 'Less',
      more: 'More',
      only: 'Only',
      switchOpt: 'Switch',
      split: 'Split',
      meatVeg: 'meat, veg',
      riceLoMein: 'rice, lo mein',
      specialCondiment: 'Special Condiment',
      modifyPrice: 'Modify Price',
      addToTicket: 'Add Item',
      required: 'Required',
      optional: 'Optional',
      noSelection: 'None',
      close: 'Close'
    },
    customer: {
      tel: 'Tel:',
      orderType: 'Order Type',
      delivery: 'Delivery',
      pickUp: 'Pick Up',
      otherAddress: 'Other Address',
      number: 'Number:',
      city: 'City:',
      street: 'Street:',
      zipCode: 'Zip Code:',
      apt: '#:',
      name: 'Name:',
      creditCard: 'Credit Card',
      note: 'Note:',
      deliveryFee: 'Fee:',
      promised: 'Time:',
      map: 'Map',
      viewDetail: 'View Detail',
      orderId: 'OrderID',
      ticketId: 'TicketID',
      total: 'Total',
      edit: 'Edit',
      save: 'Save',
      order: 'Order',
      close: 'Close',
      upperCase: 'Upper Case',
      lowerCase: 'Lower Case',
      space: 'Space',
      backspace: 'Backspace',
      clear: 'Clear',
      enter: 'Enter',
      recentCustomers: 'Recent Pickup Customers',
      matchingOrders: 'Past Orders',
      savedNotice: 'Pickup details saved.',
      enterNamePhone: 'Enter a pickup name and phone number.'
    },
    search: {
      dineIn: 'Dine In',
      walkIn: 'Walk In',
      pickUp: 'Pick Up',
      delivery: 'Delivery',
      all: 'All',
      unpaid: 'Unpaid',
      paid: 'Paid',
      void: 'Void',
      selectTime: 'Select Time',
      searchByOrderId: 'Search By OrderID',
      ok: 'OK',
      close: 'Close',
      notSendOrder: 'Not Sent',
      waitingOrder: 'Waiting Order',
      cash: 'Cash',
      cards: 'Cards',
      online: 'Online',
      other: 'Other',
      batchPayment: 'Batch Payment',
      onlineOrder: 'Online Order',
      totalLabel: 'Total',
      timeLabel: 'Time',
      serverLabel: 'Server',
      serverValue: 'Server',
      nameLabel: 'Name',
      totalCount: (count) => `Total:${count}`,
      loading: 'Loading orders…',
      noOrders: 'No orders found.',
      orderNotFound: (num) => `Order #${num} was not found.`,
      payModeBanner: 'Select an unpaid order to take payment',
      modifyModeBanner: 'Select an unpaid order to modify',
      emptyOrderPay: 'This order has no items yet. Modify it to add items before taking payment.',
      orderSavedNotice: (num) => `Order #${num} saved.`,
      itemCountShort: (count) => `${count} item${count === 1 ? '' : 's'}`
    },
    detail: {
      deleteOrder: 'Delete Order',
      changeOrder: 'Change Order',
      payment: 'Payment',
      unpaid: 'UnPaid',
      tip: 'Tip',
      map: 'Map',
      print: 'Print',
      printKitchen: 'Kitchen',
      reOrder: 'ReOrder',
      close: 'Close',
      storeName: 'GOLDEN DRAGON',
      serverLine: 'Server:Server',
      subTotal: 'SubTotal:',
      tax: 'Tax:',
      total: 'Total:',
      ticketId: 'TicketID:',
      thankYou: 'THANK YOU VERY MUCH!',
      cashPaid: 'Cash',
      cardPaid: 'Card',
      change: 'Change',
      cancelled: 'CANCELLED',
      cardPending: 'CARD PENDING',
      unpaidBadge: 'UNPAID',
      kitchenTitle: 'KITCHEN TICKET',
      demoStamp: 'DEMO',
      dueLabel: 'Due'
    },
    payment: {
      takePayment: 'Take Payment',
      paymentFor: (num) => `Payment for #${num}`,
      amountDue: 'Amount Due',
      cashReceived: 'Cash Received',
      exactCash: 'Exact Cash',
      changeDue: 'Change Due',
      recordCash: 'Record Cash Payment',
      startCard: 'Start Card Payment',
      cardUnavailable: 'Resolve the pending card payment before starting another.',
      cardTitle: (num) => `Card Payment for #${num}`,
      cardRecoveryTitle: (num) => `Check Card Payment #${num}`,
      cardTotal: 'Card Total',
      cardPrompt: 'Charge this amount on the separate card terminal. Wait for approval before recording.',
      cardRecoveryPrompt: 'Check the last transaction on the separate terminal and verify whether it approved this amount.',
      noCharge: 'No Charge Approved',
      recordApproval: 'Record Approval',
      paidTitle: (num) => `Order #${num} Paid`,
      cardRecorded: 'Card Payment Recorded',
      printKitchen: 'Print Kitchen Ticket',
      printReceipt: 'Print Receipt',
      done: 'Done',
      clear: 'Clear',
      backspace: '⌫',
      close: 'Close',
      pendingBanner: (num) => `Card payment pending on order #${num}.`,
      checkPayment: 'Check Payment'
    },
    menu: {
      title: 'Data Manager · Menu Setup',
      unsaved: 'Unsaved changes',
      discard: 'Discard Edits',
      save: 'Save Menu',
      close: 'Close',
      categories: 'Categories',
      categoryEn: 'English name',
      categoryZh: '简体中文名',
      addCategory: 'Add Category',
      removeCategory: 'Remove category',
      taxRate: 'Store Tax Rate (%)',
      taxHint: 'Set the rate before taking live orders. Enter 0 if no tax applies.',
      items: 'Items',
      addItem: 'Add Item',
      filterCategory: 'Filter by category',
      allCategories: 'All categories',
      untitledCategory: 'Untitled category',
      newItem: 'New item',
      soldOut: 'Sold out',
      emptyItems: 'Add a category, then add your first item.',
      editItem: 'Edit Item',
      selectItemHint: 'Select an item to edit its names, price, availability, and modifiers.',
      itemNameEn: 'Item name (English)',
      itemNameZh: '菜名（简体中文，可选）',
      category: 'Category',
      price: 'Price ($)',
      taxable: 'Taxable',
      modifiers: 'Modifiers',
      groupNameEn: 'Group name (EN)',
      groupNameZh: '分组中文名',
      requireOne: 'Require one option',
      optionNameEn: 'Option (EN)',
      optionNameZh: '选项中文名',
      addPrice: 'Add ($)',
      addOption: 'Add Option',
      removeGroup: 'Remove Group',
      addGroup: 'Add Modifier Group',
      groupFallback: (index) => `Group ${index + 1}`,
      backupTitle: 'Register Backup',
      backupHint: 'Save a copy of the menu, current ticket, and order history.',
      saveBackup: 'Save Backup…',
      savedNotice: 'Menu saved.',
      backupSavedNotice: 'Register backup saved.'
    },
    updates: {
      title: 'Software Update',
      versionLabel: (version) => `Version v${version}`,
      check: 'Check for Updates',
      checking: 'Checking…',
      installAndRestart: 'Install & Restart',
      upToDate: 'You are on the latest version.',
      available: (version) =>
        `Version v${version} is available. A database backup will be saved automatically before updating.`,
      blockedPendingCard: 'Resolve the pending card payment before installing an update.',
      backingUp: 'Backing up register database…',
      downloading: (percent) => (percent === null ? 'Downloading update…' : `Downloading update… ${percent}%`),
      installing: 'Installing update and restarting…',
      notConfigured: 'Updater signing key is not configured yet. See README.md to set up GitHub Releases.'
    },
    dialogs: {
      clearTitle: 'Clear this ticket?',
      clearBody: 'This removes the items and pickup details from the current ticket.',
      keepTicket: 'Keep Ticket',
      clearTicket: 'Clear Ticket',
      cancelTitle: (num) => `Cancel order #${num}?`,
      cancelBodyPickup: 'Tell the kitchen if it already has the printed ticket.',
      cancelBodyWalkIn: 'The unpaid order will stay in Orders as cancelled.',
      keepOrder: 'Keep Order',
      cancelOrder: 'Cancel Order',
      cancelledNotice: (num) => `Order #${num} cancelled.`
    },
    phase1: {
      specialDishTitle: 'Special Dish',
      specialCondimentTitle: 'Special Condiment',
      modifyPriceTitle: 'Modify Price',
      discountTitle: 'Discount / Coupon',
      tipTitle: 'Tip / Gratuity',
      percentMode: 'Percent (%)',
      amountMode: 'Amount ($)',
      clearDiscount: 'Clear Discount',
      clearTip: 'Clear Tip',
      discountLabel: 'Discount',
      tipLabel: 'Tip',
      taxable: 'Taxable',
      apply: 'Apply',
      freeBtn: 'Free ($0.00)',
      itemNameEn: 'Item name (English)',
      itemNameZh: 'Name (Simplified Chinese, optional)',
      condimentNote: 'Condiment / note',
      newPrice: 'New unit price ($)',
      unitPrice: 'Unit price ($)',
      upchargePrice: 'Upcharge ($)',
      upchargeActive: (val) => `+$${val}`,
      unpaidTitle: (num) => `Reopen order #${num} as unpaid?`,
      unpaidBody: 'This changes the order status back to Unpaid so it can be modified or paid again.',
      confirmUnpaid: 'Mark Unpaid',
      reorderedNotice: (num) => `Reordered as new ticket #${num}.`,
      reopenedUnpaidNotice: (num) => `Order #${num} reopened as unpaid.`,
      noNewItems: 'No new items to send to the kitchen.',
      sentPartNotice: (num) => `New items sent for #${num}.`,
      addedCondiment: (name) => `Added: ${name.replace(/^Add\s+/i, '')}`,
      enterName: 'Enter a name first.',
      enterValidPrice: 'Enter a valid price ($0.00 to $10,000.00).',
      sentBadge: '✓',
      newItemsTitle: 'KITCHEN ADD-ON',
      saveFirstForDetail: 'Add an item first to view order details.'
    },
    phase2: {
      deliveryFeeLabel: 'Delivery',
      deliveryFeeTitle: 'Delivery Charge',
      guestsTitle: 'Change Number of Guests',
      guestsLabel: (count) => `${count} Guest${count === 1 ? '' : 's'}`,
      tableLabel: (table) => `Table ${table}`,
      dineInTitle: 'Dine In · Tables',
      selectGuests: 'Guests:',
      openTable: 'Open',
      tableVacant: 'Available',
      driverTitle: 'Assign Driver · Deliveries',
      unassigned: 'Unassigned',
      allDeliveries: 'All Open',
      customDriver: 'Driver name',
      assign: 'Assign',
      clearDriver: 'Clear Driver',
      noDeliveries: 'No open delivery orders.',
      driverSummary: 'Driver Summary',
      driverAssignedNotice: (num, driver) => (driver ? `Order #${num} assigned to ${driver}.` : `Driver cleared on order #${num}.`),
      noAddressForMap: 'No street address on this order.',
      addressSwitched: (index, total) => `Address ${index} of ${total}`,
      noOtherAddress: 'No additional saved addresses for this customer.',
      customerSaved: 'Customer record saved.',
      onlyDeliveryFee: 'Switch to Delivery before setting a delivery charge.',
      onlyDineInGuests: 'Switch to Dine In before changing guest count.'
    },
    phase3: {
      reportsTitle: 'Reports · Batch Summary',
      today: 'Today',
      yesterday: 'Yesterday',
      from: 'From',
      to: 'To',
      refresh: 'Refresh',
      printReport: 'Print Report',
      paidOrders: 'Paid Orders',
      grandTotal: 'Grand Total',
      cashSales: 'Cash',
      cardSales: 'Card',
      openUnpaid: 'Open Unpaid',
      voidOrders: 'Void / Cancelled',
      byChannel: 'By Order Type',
      batchReportTitle: 'BATCH REPORT',
      allDates: 'All Dates',
      payCash: 'Pay Cash',
      payCard: 'Pay Card',
      selectedCount: (count) => `${count} selected`,
      batchPaidNotice: (count) => `${count} order(s) marked paid.`,
      combineTitle: (num) => `Combine into #${num}`,
      combineHint: 'Select another unpaid ticket to merge all of its items into this order:',
      noOtherOpenOrders: 'No other unpaid orders available.',
      combinedNotice: (num) => `Merged into order #${num}.`,
      splitTitle: (num) => `Split Ticket #${num}`,
      transferTitle: (num) => `Transfer Dishes from #${num}`,
      selectItems: 'Select items to move:',
      selectTarget: 'Choose destination ticket:',
      splitAction: 'Split to New Ticket',
      transferAction: 'Transfer Items',
      splitCreatedNotice: (num) => `Created split ticket #${num}.`,
      transferredNotice: (num) => `Transferred items to order #${num}.`,
      saveFirstForOp: 'Add an item first to create a numbered ticket.'
    },
    phase4: {
      printersTitle: 'Printers & Cash Drawer',
      receiptPrinter: 'Receipt Printer',
      kitchenPrinter: 'Kitchen Printer',
      printerPlaceholder: 'Queue name or 192.168.1.50:9100',
      autoOpenDrawer: 'Auto-open drawer on cash sale',
      detectPrinters: 'Detect Printers',
      detectedPrinters: 'Detected:',
      noPrintersDetected: 'No system print queues found.',
      testPrint: 'Test Print',
      openDrawer: 'Open Drawer',
      savePrintersHint: 'Use Save Menu above to store printer settings.',
      drawerOpenedNotice: 'Cash drawer kick signal sent.',
      testPrintSentNotice: (target) => `Test slip sent to ${target}.`,
      escposSentNotice: (kind) => `Sent ${kind} slip to thermal printer.`,
      enterPrinterFirst: 'Enter or select a printer first.'
    }
  },
  zh: {
    brand: '金龙餐厅',
    demoBadge: '演示',
    openingRegister: '正在打开收银机…',
    retry: '重试',
    notAvailable: (feature) => `“${feature}”功能暂未开放。`,
    close: '关闭',
    cancel: '取消',
    confirm: '确认',
    keep: '保留',
    save: '保存',
    print: '打印',
    done: '完成',
    clear: '清空',
    prev: '上一页',
    next: '下一页',
    first: '首页',
    last: '末页',
    ok: '确定',
    yes: '是',
    no: '否',
    home: {
      dineIn: '堂吃',
      walkIn: '外等',
      delivery: '外卖',
      searchOrder: '查单',
      changeOrder: '改单',
      payment: '付款',
      worktime: '时间卡',
      managerRoom: '工作室',
      giftCard: '礼物卡',
      exit: '退出',
      langSwitch: '中文/En',
      open: '开钱箱',
      reports: '查账',
      dataManager: '数据管理',
      assignDriver: '分配司机',
      map: '地图',
      tel: '电话',
      clear: '注销',
      exitNotice: '请关闭窗口以退出收银系统。',
      nothingToClear: '当前没有可清空的订单。'
    },
    checkout: {
      walkIn: '外等',
      pickUp: '自取',
      itemCount: '项数',
      subTotal: '小计',
      tax: '税',
      total: '总计',
      orderType: '订单类型',
      langToggle: 'EN/中文',
      soldOut: '售罄',
      emptyTicket: '请点击右侧菜品下单',
      condiment: '配料',
      specialCondiment: '特殊配料',
      specialDish: '特别菜',
      off10: '9折',
      off20: '8折',
      modifyPrice: '改价',
      functionBtn: '功能',
      newOrder: '新单',
      sendPart: '分送',
      saveClose: '保存/关闭',
      searchOrder: '查单',
      save: '保存',
      print: '打印',
      sendOrder: '送单',
      payment: '付款',
      draftSaved: '订单草稿已保存。',
      setTaxFirst: '请先在“数据管理”中设置税率。',
      emptyMenu: '暂无菜品。',
      openMenu: '数据管理',
      pickupSaved: (num) => `自取单 #${num} 已送厨房。`,
      noTicketToPrint: '当前没有已保存的订单可打印。',
      noSelection: '请先选中一行菜品。'
    },
    fn: {
      title: '编辑',
      combineTickets: '合单',
      modifyPrice: '改价',
      changeServer: '换服务员',
      splitTicket: '分单',
      free: '免单',
      tip: '小费',
      transferDish: '转菜',
      gratuity: '服务费',
      coupon: '优惠券',
      discount: '折扣',
      deliveryCharge: '外卖费',
      changeGuests: '修改人数',
      detailInfo: '详细信息',
      customerInfo: '顾客信息',
      time: '时间',
      specialDish: '特别菜',
      sendPart: '分送',
      close: '关闭'
    },
    condiments: {
      with: '加',
      add: '另加',
      no: '不要',
      less: '少',
      more: '多',
      only: '只要',
      switchOpt: '换',
      split: '分开',
      meatVeg: '肉, 菜',
      riceLoMein: '饭, 捞面',
      specialCondiment: '特殊配料',
      modifyPrice: '改价',
      addToTicket: '加入订单',
      required: '必选',
      optional: '可选',
      noSelection: '无',
      close: '关闭'
    },
    customer: {
      tel: '电话:',
      orderType: '订单类型',
      delivery: '外卖',
      pickUp: '自取',
      otherAddress: '其他地址',
      number: '门牌:',
      city: '城市',
      street: '街道:',
      zipCode: '邮编:',
      apt: '室号',
      name: '姓名:',
      creditCard: '信用卡',
      note: '备注:',
      deliveryFee: '外卖费',
      promised: '取餐:',
      map: '地图',
      viewDetail: '查看详情',
      orderId: '订单号',
      ticketId: '小票号',
      total: '总计',
      edit: '编辑',
      save: '保存',
      order: '点菜',
      close: '关闭',
      upperCase: '大写',
      lowerCase: '小写',
      space: '空格',
      backspace: '退格',
      clear: '清空',
      enter: '回车',
      recentCustomers: '最近自取顾客',
      matchingOrders: '历史订单',
      savedNotice: '自取信息已保存。',
      enterNamePhone: '请输入顾客姓名和电话号码。'
    },
    search: {
      dineIn: '堂吃',
      walkIn: '外等',
      pickUp: '自取',
      delivery: '外卖',
      all: '全部',
      unpaid: '未付',
      paid: '已付',
      void: '作废',
      selectTime: '选时间',
      searchByOrderId: '按单号查',
      ok: '确定',
      close: '关闭',
      notSendOrder: '未送单',
      waitingOrder: '待处理单',
      cash: '现金',
      cards: '刷卡',
      online: '网单',
      other: '其他',
      batchPayment: '批量付款',
      onlineOrder: '网络订单',
      totalLabel: '总计',
      timeLabel: '时间',
      serverLabel: '服务员',
      serverValue: '服务员',
      nameLabel: '姓名',
      totalCount: (count) => `共:${count}`,
      loading: '正在加载订单…',
      noOrders: '暂无订单。',
      orderNotFound: (num) => `未找到订单 #${num}。`,
      payModeBanner: '请选择要付款的未付订单',
      modifyModeBanner: '请选择要修改的未付订单',
      emptyOrderPay: '该订单暂无菜品，请先修改订单添加菜品后再收款。',
      orderSavedNotice: (num) => `订单 #${num} 已保存。`,
      itemCountShort: (count) => `${count} 项`
    },
    detail: {
      deleteOrder: '删单',
      changeOrder: '改单',
      payment: '付款',
      unpaid: '未付',
      tip: '小费',
      map: '地图',
      print: '打印',
      printKitchen: '厨房单',
      reOrder: '重下',
      close: '关闭',
      storeName: '金龙餐厅',
      serverLine: '服务员:Server',
      subTotal: '小计:',
      tax: '税:',
      total: '总计:',
      ticketId: '小票号:',
      thankYou: '非常感谢您的光临！',
      cashPaid: '现金',
      cardPaid: '刷卡',
      change: '找零',
      cancelled: '已取消',
      cardPending: '刷卡待确认',
      unpaidBadge: '未付款',
      kitchenTitle: '厨房单',
      demoStamp: '演示',
      dueLabel: '取餐时间'
    },
    payment: {
      takePayment: '收款',
      paymentFor: (num) => `订单 #${num} 付款`,
      amountDue: '应付金额',
      cashReceived: '实收现金',
      exactCash: '正好金额',
      changeDue: '找零',
      recordCash: '确认现金付款',
      startCard: '刷卡付款',
      cardUnavailable: '请先处理待确认的刷卡订单。',
      cardTitle: (num) => `订单 #${num} 刷卡`,
      cardRecoveryTitle: (num) => `核对订单 #${num} 刷卡`,
      cardTotal: '刷卡金额',
      cardPrompt: '请在独立刷卡机上收取此金额，确认成功后再记录。',
      cardRecoveryPrompt: '请查看独立刷卡机上一笔交易，确认是否已扣款成功。',
      noCharge: '未扣款成功',
      recordApproval: '确认已扣款',
      paidTitle: (num) => `订单 #${num} 已付款`,
      cardRecorded: '已记录刷卡付款',
      printKitchen: '打印厨房单',
      printReceipt: '打印小票',
      done: '完成',
      clear: '清空',
      backspace: '退格',
      close: '关闭',
      pendingBanner: (num) => `订单 #${num} 刷卡待确认。`,
      checkPayment: '核对付款'
    },
    menu: {
      title: '数据管理 · 菜单设置',
      unsaved: '有未保存的更改',
      discard: '放弃修改',
      save: '保存菜单',
      close: '关闭',
      categories: '菜品分类',
      categoryEn: '英文名称',
      categoryZh: '简体中文名',
      addCategory: '添加分类',
      removeCategory: '删除分类',
      taxRate: '门店税率 (%)',
      taxHint: '正式开单前请先设置税率，免税请填 0。',
      items: '菜品',
      addItem: '添加菜品',
      filterCategory: '按分类筛选',
      allCategories: '全部分类',
      untitledCategory: '未命名分类',
      newItem: '新菜品',
      soldOut: '售罄',
      emptyItems: '请先添加分类，再添加第一个菜品。',
      editItem: '编辑菜品',
      selectItemHint: '选择菜品以编辑中英文名、价格、售罄状态和配料。',
      itemNameEn: '菜名（英文）',
      itemNameZh: '菜名（简体中文，可选）',
      category: '所属分类',
      price: '价格 ($)',
      taxable: '含税',
      modifiers: '加料 / 规格',
      groupNameEn: '分组名（英文）',
      groupNameZh: '分组名（中文）',
      requireOne: '必选一项',
      optionNameEn: '选项名（英文）',
      optionNameZh: '选项名（中文）',
      addPrice: '加价 ($)',
      addOption: '添加选项',
      removeGroup: '删除分组',
      addGroup: '添加规格组',
      groupFallback: (index) => `分组 ${index + 1}`,
      backupTitle: '数据备份',
      backupHint: '保存菜单、当前订单及历史订单的数据库副本。',
      saveBackup: '保存备份…',
      savedNotice: '菜单已保存。',
      backupSavedNotice: '数据备份已保存。'
    },
    updates: {
      title: '软件更新',
      versionLabel: (version) => `当前版本 v${version}`,
      check: '检查更新',
      checking: '正在检查…',
      installAndRestart: '安装并重启',
      upToDate: '当前已是最新版本。',
      available: (version) => `发现新版本 v${version}。更新前将自动备份数据库。`,
      blockedPendingCard: '请先处理待确认的刷卡订单，再安装更新。',
      backingUp: '正在备份数据库…',
      downloading: (percent) => (percent === null ? '正在下载更新…' : `正在下载更新… ${percent}%`),
      installing: '正在安装更新并重启…',
      notConfigured: '尚未配置更新签名密钥，请查看 README.md 完成发布配置。'
    },
    dialogs: {
      clearTitle: '清空当前订单？',
      clearBody: '这将移除当前订单中的所有菜品和自取信息。',
      keepTicket: '保留订单',
      clearTicket: '清空订单',
      cancelTitle: (num) => `取消订单 #${num}？`,
      cancelBodyPickup: '如果厨房已收到小票，请及时通知厨房。',
      cancelBodyWalkIn: '未付款订单将保留在历史订单中并标记为已取消。',
      keepOrder: '保留订单',
      cancelOrder: '确认取消',
      cancelledNotice: (num) => `订单 #${num} 已取消。`
    },
    phase1: {
      specialDishTitle: '特别菜',
      specialCondimentTitle: '特殊配料',
      modifyPriceTitle: '改价',
      discountTitle: '折扣 / 优惠券',
      tipTitle: '小费 / 服务费',
      percentMode: '百分比 (%)',
      amountMode: '金额 ($)',
      clearDiscount: '清除折扣',
      clearTip: '清除小费',
      discountLabel: '折扣',
      tipLabel: '小费',
      taxable: '含税',
      apply: '应用',
      freeBtn: '免单 ($0.00)',
      itemNameEn: '菜名（英文）',
      itemNameZh: '菜名（简体中文，可选）',
      condimentNote: '配料 / 备注',
      newPrice: '新单价 ($)',
      unitPrice: '单价 ($)',
      upchargePrice: '加价 ($)',
      upchargeActive: (val) => `+$${val}`,
      unpaidTitle: (num) => `将订单 #${num} 改回未付？`,
      unpaidBody: '这将把订单状态改回“未付”，以便修改或重新付款。',
      confirmUnpaid: '改回未付',
      reorderedNotice: (num) => `已重下为新单 #${num}。`,
      reopenedUnpaidNotice: (num) => `订单 #${num} 已改回未付。`,
      noNewItems: '没有新增菜品需要分送厨房。',
      sentPartNotice: (num) => `订单 #${num} 新增菜品已送厨房。`,
      addedCondiment: (name) => `已添加：${name}`,
      enterName: '请先输入名称。',
      enterValidPrice: '请输入有效金额（$0.00 - $10,000.00）。',
      sentBadge: '✓',
      newItemsTitle: '厨房加菜',
      saveFirstForDetail: '请先添加菜品再查看详情。'
    },
    phase2: {
      deliveryFeeLabel: '外卖费',
      deliveryFeeTitle: '外卖费',
      guestsTitle: '修改人数',
      guestsLabel: (count) => `${count} 位`,
      tableLabel: (table) => `${table} 桌`,
      dineInTitle: '堂吃 · 桌台',
      selectGuests: '人数:',
      openTable: '空桌',
      tableVacant: '空闲',
      driverTitle: '分配司机 · 外卖调度',
      unassigned: '未分配',
      allDeliveries: '全部外卖',
      customDriver: '司机姓名',
      assign: '分配',
      clearDriver: '取消分配',
      noDeliveries: '暂无待配送的外卖订单。',
      driverSummary: '司机汇总',
      driverAssignedNotice: (num, driver) => (driver ? `订单 #${num} 已分配给 ${driver}。` : `订单 #${num} 已取消司机分配。`),
      noAddressForMap: '此订单暂无街道地址。',
      addressSwitched: (index, total) => `地址 ${index} / ${total}`,
      noOtherAddress: '该顾客没有其他已保存地址。',
      customerSaved: '顾客资料已保存。',
      onlyDeliveryFee: '请先切换到外卖模式再设置外卖费。',
      onlyDineInGuests: '请先切换到堂吃模式再修改人数。'
    },
    phase3: {
      reportsTitle: '查账 · 日结报表',
      today: '今天',
      yesterday: '昨天',
      from: '开始',
      to: '结束',
      refresh: '刷新',
      printReport: '打印报表',
      paidOrders: '已付单数',
      grandTotal: '营业总额',
      cashSales: '现金',
      cardSales: '刷卡',
      openUnpaid: '未付订单',
      voidOrders: '作废订单',
      byChannel: '按订单类型',
      batchReportTitle: '日结报表',
      allDates: '全部日期',
      payCash: '现金结算',
      payCard: '刷卡结算',
      selectedCount: (count) => `已选 ${count} 单`,
      batchPaidNotice: (count) => `已批量结算 ${count} 单。`,
      combineTitle: (num) => `合并到订单 #${num}`,
      combineHint: '选择另一张未付订单，将其菜品合并到当前订单：',
      noOtherOpenOrders: '暂无其他未付订单可合并。',
      combinedNotice: (num) => `已合并到订单 #${num}。`,
      splitTitle: (num) => `分单 · #${num}`,
      transferTitle: (num) => `转菜 · #${num}`,
      selectItems: '选择要移动的菜品：',
      selectTarget: '选择目标订单：',
      splitAction: '拆分为新订单',
      transferAction: '转移菜品',
      splitCreatedNotice: (num) => `已拆分为新订单 #${num}。`,
      transferredNotice: (num) => `已转移菜品至订单 #${num}。`,
      saveFirstForOp: '请先添加菜品生成订单号。'
    },
    phase4: {
      printersTitle: '打印机与钱箱',
      receiptPrinter: '收据打印机',
      kitchenPrinter: '厨房打印机',
      printerPlaceholder: '打印机名称 或 192.168.1.50:9100',
      autoOpenDrawer: '现金结账时自动弹开钱箱',
      detectPrinters: '检测打印机',
      detectedPrinters: '已检测到：',
      noPrintersDetected: '未检测到系统打印机队列。',
      testPrint: '测试打印',
      openDrawer: '开钱箱',
      savePrintersHint: '请点击上方“保存”以保存打印机设置。',
      drawerOpenedNotice: '已发送开钱箱指令。',
      testPrintSentNotice: (target) => `测试小票已发送至 ${target}。`,
      escposSentNotice: (kind) => `已发送${kind}小票至热敏打印机。`,
      enterPrinterFirst: '请先输入或选择打印机。'
    }
  }
}

export const REFERENCE_CONDIMENTS: { label: string; zh: string; group: string }[] = [
  { label: 'chicken', zh: '鸡肉', group: 'A B C D E' },
  { label: 'pork', zh: '猪肉', group: 'P Q R S T' },
  { label: 'shrimp', zh: '虾', group: 'P Q R S T' },
  { label: 'beef', zh: '牛肉', group: 'A B C D E' },
  { label: 'white meat', zh: '白肉鸡', group: 'U V W XYZ' },
  { label: 'vegetable', zh: '杂菜', group: 'U V W XYZ' },
  { label: 'broccoli', zh: '西兰花', group: 'A B C D E' },
  { label: 'onion', zh: '洋葱', group: 'K L M N O' },
  { label: 'scallion', zh: '葱', group: 'P Q R S T' },
  { label: 'bean sprout', zh: '豆芽', group: 'A B C D E' },
  { label: 'mushroom', zh: '蘑菇', group: 'K L M N O' },
  { label: 'carrot', zh: '胡萝卜', group: 'A B C D E' },
  { label: 'celery', zh: '西芹', group: 'A B C D E' },
  { label: 'corn', zh: '玉米笋', group: 'A B C D E' },
  { label: 'water chestnut', zh: '马蹄', group: 'U V W XYZ' },
  { label: 'pepper', zh: '青椒', group: 'P Q R S T' },
  { label: 'bok choy', zh: '白菜', group: 'A B C D E' },
  { label: 'snow pea', zh: '雪豆', group: 'P Q R S T' },
  { label: 'egg', zh: '鸡蛋', group: 'A B C D E' },
  { label: 'peanut', zh: '花生', group: 'P Q R S T' },
  { label: 'cashew nut', zh: '腰果', group: 'A B C D E' },
  { label: 'tofu', zh: '豆腐', group: 'P Q R S T' },
  { label: 'wonton', zh: '云吞', group: 'U V W XYZ' },
  { label: 'ginger', zh: '姜', group: 'F G H I J' }
]

export const RICE_LOMEIN_CONDIMENTS: { label: string; zh: string; group: string }[] = [
  { label: 'white rice', zh: '白饭', group: 'U V W XYZ' },
  { label: 'brown rice', zh: '糙米饭', group: 'A B C D E' },
  { label: 'fried rice', zh: '炒饭', group: 'F G H I J' },
  { label: 'pork fried rice', zh: '叉烧炒饭', group: 'P Q R S T' },
  { label: 'chicken fried rice', zh: '鸡炒饭', group: 'A B C D E' },
  { label: 'shrimp fried rice', zh: '虾炒饭', group: 'P Q R S T' },
  { label: 'lo mein', zh: '捞面', group: 'K L M N O' },
  { label: 'spicy', zh: '辣', group: 'P Q R S T' },
  { label: 'extra spicy', zh: '特辣', group: 'A B C D E' },
  { label: 'mild', zh: '微辣', group: 'K L M N O' },
  { label: 'no sauce', zh: '不要汁', group: 'K L M N O' },
  { label: 'sauce on side', zh: '汁放边上', group: 'P Q R S T' },
  { label: 'extra sauce', zh: '多汁', group: 'A B C D E' },
  { label: 'crispy', zh: '脆', group: 'A B C D E' },
  { label: 'well done', zh: '熟透', group: 'U V W XYZ' },
  { label: 'steamed', zh: '清蒸', group: 'P Q R S T' }
]
