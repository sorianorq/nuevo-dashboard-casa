/**
 * Único punto de acceso a datos de la app.
 *
 * Reglas (CLAUDE.md):
 * - Las pantallas no hacen consultas sueltas: importan desde aquí.
 * - Todas las funciones reciben un DataContext validado en el servidor y
 *   filtran por `owner` (Balance) y rol, aunque RLS sea todavía laxa.
 * - Solo `flow = 'normal'` cuenta en ingresos y gastos.
 * - Supermercado: `supermarket_purchases`, agrupado por `catId`.
 */
import "server-only";

export {
  getSession,
  getDataContext,
  assertOwner,
  type Session,
  type DataContext,
} from "./session";

export { getSummary, type Summary, type ConceptSpendRow } from "./summary";
export {
  listConcepts,
  createConcept,
  type ConceptOption,
  type ConceptSection,
} from "./concepts";
export {
  listAccounts,
  createAccount,
  listAccountsWithCounts,
  deleteAccount,
  RAW_ACCOUNT_NAME,
  type Account,
  type AccountType,
  type AccountRow,
} from "./accounts";
export {
  listTransactions,
  countWithoutConcept,
  nextWithoutConcept,
  setTransactionConcept,
  setTransactionFlow,
  findSimilar,
  applyConceptToMany,
  proposeConcepts,
  type ConceptProposal,
  conceptHistory,
  type Flow,
  type Transaction,
  type TxFilters,
  type TxType,
} from "./transactions";
export { getTemplate, saveTemplate, existingImportKeys, insertTransactions } from "./imports";
export { getBalance, type BalanceData } from "./balance";
export {
  setManualAmount,
  setCellComment,
  createBalanceConcept,
  updateBalanceConcept,
  moveBalanceConcept,
  reorderBalanceConcept,
  setConceptArchived,
  previewDeleteConcept,
  setConceptNote,
  manualConflicts,
  deleteBalanceConcept,
  type DeletePreview,
  setConceptHidden,
  type NewConceptInput,
} from "./balance-edit";
export { getSupermarket, type SupermarketData } from "./supermarket";
export {
  createPurchase,
  updatePurchase,
  deletePurchase,
  listStores,
  uploadPendingTicket,
  removeTicketPhoto,
  ticketPhotoUrl,
  type PurchaseInput,
  type PaidBy,
  type TicketLine,
} from "./supermarket-edit";
export { receiptsOwnerId, purchasesBetweenForImport, addImportedPurchase, type ExistingPurchase } from "./email-receipts";
export {
  userIdByEmail,
  amexExpensesBetween,
  amexHashesPresent,
  addAmexExpenses,
  type ExistingAmex,
  type NewAmexExpense,
} from "./amex-import";
export { getAmexLive, addSumanzaCharge } from "./amex-live";
export {
  getAmex,
  getQuickAddData,
  listManualPayments,
  listAmexRows,
  getAmexControl,
  getTransferProposals,
  listAmexMerchants,
  type AmexMerchant,
  type AmexControl,
  listPagosConcepts,
  type AmexData,
  type ManualRow,
  type QuickAddData,
} from "./pagos";
export { savePayment, deletePayment, markTransferred, confirmTransferMatch, assignAmexMerchantConcept, createPaymentMethod, type PaymentInput } from "./pagos-edit";
export { getBudget, setBudgets, createBudgetConcept, type BudgetData, type NewBudgetConcept } from "./budget";
export { getFlow, saveFlow, type FlowData } from "./flow";
export {
  listBankConnections,
  listBankBalances,
  listBalanceAccounts,
  casaMainAccount,
  casaMainBalance,
  type BalanceAccount,
  type LiveBalance,
  createPendingBankSession,
  findPendingBankSession,
  activateBankSession,
  dropBankSession,
  bankSessionExternalId,
  setBankLink,
  bankLinkFor,
  markSynced,
  lastTransactionDay,
  linkableAccounts,
  type BankSession,
  type BankLink,
} from "./bank";
export {
  listConversations,
  getConversation,
  saveConversation,
  deleteConversation,
  AssistantStoreMissing,
  type ConversationSummary,
  type StoredConversation,
} from "./assistant";
