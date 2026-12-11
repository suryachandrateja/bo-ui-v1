import { createRouter, createWebHashHistory, type RouteLocationGeneric } from 'vue-router'

function legacyCatalogRedirect(to: RouteLocationGeneric) {
  const { kind, ...query } = to.query
  const selectedKind = Array.isArray(kind) ? kind[0] : kind
  return selectedKind
    ? { name: 'landscape.kind', params: { kind: String(selectedKind) }, query }
    : { name: 'landscape', query }
}

function legacyClassificationRedirect(scheme: string) {
  return (to: RouteLocationGeneric) => ({
    name: 'templates.classifications',
    query: { ...to.query, scheme },
  })
}

/**
 * The shell has four stable destinations. Bank-defined object kinds remain
 * deployment data, so a parameterized landscape route can present any model
 * without compiling Product, Offer, or another client taxonomy into the UI.
 */
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      redirect: { name: 'landscape' },
    },
    {
      path: '/data-platform',
      name: 'data-platform',
      component: () => import('../views/data-platform/DataPlatformView.vue'),
    },
    {
      path: '/data-platform/sources/:source',
      name: 'data-platform.source',
      component: () => import('../views/data-platform/DataSourceView.vue'),
      props: true,
    },
    {
      path: '/data-platform/rules',
      name: 'data-platform.rules',
      component: () => import('../views/data-platform/RuleLibraryView.vue'),
    },
    {
      path: '/data-platform/rules/new',
      name: 'data-platform.rule.new',
      component: () => import('../views/data-platform/RuleBuilderView.vue'),
    },
    {
      path: '/data-platform/rules/:decision/edit',
      name: 'data-platform.rule.edit',
      component: () => import('../views/data-platform/RuleBuilderView.vue'),
      props: true,
    },
    {
      path: '/data-platform/rules/:decision/applications/new',
      name: 'data-platform.rule.application.new',
      component: () => import('../views/data-platform/RuleApplicationView.vue'),
      props: true,
    },
    {
      path: '/data-platform/applications/:application',
      name: 'data-platform.rule.application',
      component: () => import('../views/data-platform/RuleApplicationView.vue'),
      props: true,
    },
    {
      path: '/data-platform/rules/:decision',
      name: 'data-platform.rule',
      component: () => import('../views/data-platform/RuleDetailView.vue'),
      props: true,
    },
    {
      path: '/data-platform/decisions/:decision',
      redirect: (to) => ({ name: 'data-platform.rule', params: { decision: to.params.decision } }),
    },
    {
      path: '/data-platform/outputs/:product',
      name: 'data-platform.product',
      component: () => import('../views/data-platform/DataProductView.vue'),
      props: true,
    },
    {
      path: '/ask',
      name: 'investigations.ask',
      component: () => import('../views/InvestigationView.vue'),
    },
    {
      path: '/investigations/:runId',
      name: 'investigations.detail',
      component: () => import('../views/InvestigationView.vue'),
      props: true,
    },
    {
      path: '/landscape',
      name: 'landscape',
      component: () => import('../views/LandscapeView.vue'),
    },
    {
      path: '/landscape/business-objects',
      name: 'landscape.objects',
      component: () => import('../views/LandscapeView.vue'),
    },
    {
      path: '/landscape/audiences',
      name: 'landscape.audiences',
      redirect: legacyClassificationRedirect('AUDIENCE'),
    },
    {
      path: '/landscape/business-capabilities',
      name: 'landscape.capabilities',
      redirect: legacyClassificationRedirect('BUSINESS_CAPABILITY'),
    },
    {
      path: '/landscape/change-sets',
      name: 'landscape.change-sets',
      component: () => import('../views/library/ChangeSetsView.vue'),
    },
    {
      path: '/landscape/change-sets/:changeSetId',
      name: 'landscape.change-sets.detail',
      component: () => import('../views/library/ChangeSetDetailView.vue'),
      props: true,
    },
    {
      path: '/landscape/:kind',
      name: 'landscape.kind',
      component: () => import('../views/LandscapeView.vue'),
    },
    {
      path: '/library',
      name: 'library',
      redirect: { name: 'landscape' },
    },
    {
      path: '/library/business-objects',
      name: 'library.objects',
      redirect: { name: 'landscape.objects' },
    },
    {
      path: '/library/connections',
      name: 'library.connections',
      redirect: { name: 'landscape.objects' },
    },
    {
      path: '/changes',
      alias: '/library/change-sets',
      name: 'library.change-sets',
      redirect: { name: 'landscape.change-sets' },
    },
    {
      path: '/changes/:changeSetId',
      alias: '/library/change-sets/:changeSetId',
      name: 'library.change-sets.detail',
      redirect: (to) => ({
        name: 'landscape.change-sets.detail',
        params: { changeSetId: to.params.changeSetId },
      }),
    },
    {
      path: '/administration',
      alias: '/library/identity',
      name: 'library.identities',
      component: () => import('../views/library/IdentityDirectoryView.vue'),
    },
    {
      path: '/administration/new',
      alias: '/library/identity/new',
      name: 'library.identities.new',
      component: () => import('../views/library/IdentityCreateView.vue'),
    },
    {
      path: '/administration/:identityId',
      alias: '/library/identity/:identityId',
      name: 'library.identities.detail',
      component: () => import('../views/library/IdentityDetailView.vue'),
      props: true,
    },
    {
      path: '/administration/object-kinds',
      name: 'administration.object-kinds',
      component: () => import('../views/settings/CollectionsSettingsView.vue'),
    },
    {
      path: '/administration/object-kinds/new',
      name: 'administration.object-kinds.new',
      component: () => import('../views/settings/CollectionCreateView.vue'),
    },
    {
      path: '/administration/system',
      name: 'administration.system',
      redirect: { name: 'library.identities' },
    },
    { path: '/administration/ledger-features', redirect: { name: 'library.identities' } },
    { path: '/library/users', redirect: { name: 'library.identities' } },
    { path: '/catalog', redirect: legacyCatalogRedirect },
    {
      path: '/objects/:node',
      alias: ['/library/:node', '/library/business-objects/:node'],
      name: 'object',
      component: () => import('../views/ObjectView.vue'),
      props: true,
      children: [
        {
          path: '',
          name: 'object.index',
          redirect: (to) => ({ name: 'object.overview', params: to.params }),
        },
        {
          path: 'overview',
          name: 'object.overview',
          component: () => import('../views/object/ObjectOverviewTab.vue'),
          props: true,
        },
        {
          path: 'capabilities',
          name: 'object.capabilities',
          redirect: (to) => ({ name: 'object.content', params: to.params }),
        },
        {
          path: 'contract',
          name: 'object.contract',
          redirect: (to) => ({ name: 'object.content', params: to.params }),
        },
        {
          path: 'configuration',
          name: 'object.content',
          component: () => import('../views/object/ContentTab.vue'),
          props: true,
        },
        {
          path: 'connections',
          name: 'object.relationships',
          component: () => import('../views/object/RelationshipsTab.vue'),
          props: true,
        },
        {
          path: 'changes',
          name: 'object.history',
          component: () => import('../views/object/HistoryTab.vue'),
          props: true,
        },
        {
          path: 'content',
          redirect: (to) => ({ name: 'object.content', params: to.params }),
        },
        {
          path: 'relationships',
          redirect: (to) => ({ name: 'object.relationships', params: to.params }),
        },
        {
          path: 'history',
          redirect: (to) => ({ name: 'object.history', params: to.params }),
        },
      ],
    },
    {
      path: '/design',
      alias: '/templates',
      name: 'templates',
      component: () => import('../views/TemplatesHomeView.vue'),
    },
    {
      path: '/design/object-types',
      alias: ['/templates/business-objects', '/design/business-objects'],
      name: 'templates.objects',
      component: () => import('../views/settings/TemplatesSettingsView.vue'),
    },
    {
      path: '/design/collections',
      alias: '/templates/collections',
      name: 'templates.collections',
      redirect: { name: 'administration.object-kinds' },
    },
    {
      path: '/design/collections/new',
      alias: '/templates/collections/new',
      name: 'templates.collections.new',
      redirect: { name: 'administration.object-kinds.new' },
    },
    {
      path: '/design/object-types/new',
      alias: ['/templates/business-objects/new', '/design/business-objects/new'],
      name: 'templates.objects.new',
      component: () => import('../views/settings/ObjectTemplateCreateView.vue'),
    },
    {
      path: '/design/object-types/:objectKind/:objectType',
      name: 'templates.objects.detail',
      component: () => import('../views/settings/ObjectTypeDetailView.vue'),
      props: true,
    },
    {
      path: '/design/relationship-definitions',
      alias: ['/templates/connections', '/design/connections'],
      name: 'templates.connections',
      component: () => import('../views/settings/ConnectionsSettingsView.vue'),
    },
    {
      path: '/design/relationship-definitions/new',
      alias: ['/templates/connections/new', '/design/connections/new'],
      name: 'templates.connections.new',
      component: () => import('../views/settings/ConnectionTemplateCreateView.vue'),
    },
    {
      path: '/design/relationship-definitions/:linkDefinition',
      name: 'templates.connections.detail',
      component: () => import('../views/settings/RelationshipDefinitionDetailView.vue'),
      props: true,
    },
    {
      path: '/design/audiences',
      name: 'templates.audiences',
      redirect: legacyClassificationRedirect('AUDIENCE'),
    },
    {
      path: '/design/governance/business-classifications',
      name: 'templates.classifications',
      component: () => import('../views/settings/BusinessClassificationsView.vue'),
    },
    {
      path: '/design/governance/views',
      name: 'templates.views',
      component: () => import('../views/settings/LensesSettingsView.vue'),
    },
    {
      path: '/design/governance/lenses',
      name: 'templates.lenses',
      redirect: { name: 'templates.views' },
    },
    { path: '/design/lenses', redirect: { name: 'templates.views' } },
    {
      path: '/design/capabilities',
      name: 'templates.capabilities',
      redirect: legacyClassificationRedirect('BUSINESS_CAPABILITY'),
    },
    {
      path: '/design/governance/metadata-policies',
      name: 'templates.metadata-policies',
      component: () => import('../views/settings/MetadataPoliciesSettingsView.vue'),
    },
    { path: '/design/governance-policies', redirect: { name: 'templates.metadata-policies' } },
    { path: '/design/metadata-policies', redirect: { name: 'templates.metadata-policies' } },
    { path: '/settings', redirect: { name: 'templates' } },
    { path: '/settings/collections', redirect: { name: 'administration.object-kinds' } },
    { path: '/settings/templates', redirect: { name: 'templates.objects' } },
    { path: '/settings/connections', redirect: { name: 'templates.connections' } },
    { path: '/model', redirect: { name: 'templates' } },
    { path: '/:pathMatch(.*)*', redirect: { name: 'landscape' } },
  ],
  scrollBehavior: (to) => (
    to.hash ? { el: to.hash, top: window.innerWidth <= 1050 ? 116 : 76 } : { top: 0 }
  ),
})
