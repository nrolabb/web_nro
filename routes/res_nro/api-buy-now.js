const { requireResNroEnabled, requireResNroLoginApi } = require('../../middleware/res-nro.middleware');
const resNroHelper = require('../../helper/res-nro');

module.exports = {
  name: 'api/res-nro/buy-now',
  method: 'POST',
  middleware: [requireResNroEnabled, requireResNroLoginApi],
  run: async ({ req, res, sql }) => {
    const result = await resNroHelper.checkoutItems(sql, req.auth.id, {
      mode: 'buy_now',
      resId: req.body?.resId
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({
        success: false,
        error: true,
        code: result.code || null,
        balance: result.balance,
        required: result.required,
        message: result.message
      });
    }
    return res.json({
      success: true,
      balance: result.balance,
      totalPaid: result.totalPaid,
      purchasedCount: result.purchasedCount,
      cartCount: result.cartCount,
      purchasedItems: result.purchasedItems,
      boughtItems: result.boughtItems,
      message: result.message
    });
  }
};
