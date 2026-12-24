return {
  {
    "AstroNvim/astrolsp",
    ---@type AstroLSPOpts
    opts = {
      autocmds = {
        oxlint_fix_all = {
          cond = function(client, _)
            return client.name == "oxlint"
          end,
          {
            event = "BufWritePre",
            desc = "Fix all Oxlint problems on save",
            command = "LspOxlintFixAll",
          },
        },
      },
    },
  },
}
