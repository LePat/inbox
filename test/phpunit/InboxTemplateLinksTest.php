<?php
/* Copyright (C) 2026 THERSANE www.thersane.fr
 * Copyright (C) 2026 DOLIEXPERT www.doliexpert.com
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

/**
 * \file    inbox/test/phpunit/InboxTemplateLinksTest.php
 * \ingroup inbox
 * \brief   1.170.3: a variable in the address of a link of a template (online signature) keeps its value
 */

// From the command line only, never from the web: test/ stays in the Git branches
if (PHP_SAPI !== 'cli') {
	http_response_code(404);
	exit;
}

require_once __DIR__.'/InboxTestCase.php';
dol_include_once('/inbox/class/inboxtemplates.class.php');

/**
 * No mail server needed: the template is only filled
 */
class InboxTemplateLinksTest extends InboxTestCase
{
	/**
	 * A link whose address is a variable with a query (« & ») keeps its address, its style and its text variable
	 *
	 * @return void
	 */
	public function testLinkAddressWithQuery()
	{
		$url = 'https://erp.inbox-test.invalid/public/onlinesign/newonlinesign.php?source=proposal&ref=PR2612-0001&securekey=abc123';
		$tpl = '<p style="text-align: center;"><a href="__ONLINE_SIGN_URL__" style="display:inline-block;padding:12px 24px">Sign</a></p>'
			.'<p><a href="__ONLINE_SIGN_URL__">__ONLINE_SIGN_URL__</a></p>';
		$out = InboxTemplates::toEditor($tpl, array('ONLINE_SIGN_URL' => $url));

		$doc = new DOMDocument();
		$previous = libxml_use_internal_errors(true);
		$doc->loadHTML('<?xml encoding="UTF-8"><html><body>'.$out.'</body></html>', LIBXML_NONET | LIBXML_HTML_NODEFDTD);
		libxml_clear_errors();
		libxml_use_internal_errors($previous);
		$links = $doc->getElementsByTagName('a');
		$this->assertSame(2, $links->length);
		foreach ($links as $a) {
			$this->assertSame($url, $a->getAttribute('href'));
		}
		$this->assertStringContainsString('padding:12px 24px', $links->item(0)->getAttribute('style'));
		$this->assertStringContainsString('data-inbox-var="ONLINE_SIGN_URL"', $out);
	}

	/**
	 * Editing of a template (no values): the variable of the address is kept as it is
	 *
	 * @return void
	 */
	public function testLinkAddressWithoutValues()
	{
		$out = InboxTemplates::toEditor('<p><a href="https://erp.inbox-test.invalid/?a=1&amp;b=__REF__">x</a></p>', null);
		$this->assertStringContainsString('b=__REF__', $out);
	}
}
